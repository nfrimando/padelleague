import { NextResponse } from "next/server";
import {
  getAuthorizedAdminClient,
  isRecord,
  normalizeRequiredPositiveInteger,
} from "@/app/api/admin/_lib/auth";
import { readLedgerEventsForMatch } from "@/app/api/admin/_lib/ledger";
import { calculateRatings } from "@/lib/ratingCalculator";
import { reanchorPlayerChainsAfter } from "@/lib/ratings/reanchorChain";
import { resolvePreMatchRatings } from "@/lib/resolvePreMatchRatings";
import { notifyMatchCompleted } from "@/lib/email/notifications/matchCompleted";
import { resolveMatchPredictions } from "@/lib/predictions/resolveMatchPredictions";
import { parseSets } from "../../_lib/matchInput";
import { loadMatchTeams, teamPlayerIds } from "../../_lib/matchTeams";
import { checkReviseEligibility } from "../../_lib/reviseEligibility";

/** Can this match's score be revised right now? Used by the admin match sheet. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const matchId = normalizeRequiredPositiveInteger((await params).matchId);
  if (matchId === null) {
    return NextResponse.json({ error: "matchId must be a positive integer." }, { status: 400 });
  }
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;
  const { supabase } = authResult;

  const teams = await loadMatchTeams(supabase, matchId);
  if (!teams.ok) return teams.response;
  const eligibility = await checkReviseEligibility(
    supabase,
    matchId,
    teamPlayerIds(teams.team1, teams.team2),
  );
  return NextResponse.json(
    eligibility.ok ? { eligible: true } : { eligible: false, reason: eligibility.error },
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const { matchId: rawMatchId } = await params;
  const matchId = normalizeRequiredPositiveInteger(rawMatchId);

  if (matchId === null) {
    return NextResponse.json(
      { error: "matchId must be a positive integer." },
      { status: 400 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isRecord(payload) || !Array.isArray(payload.sets)) {
    return NextResponse.json(
      { error: "Body must be a JSON object with a sets array." },
      { status: 400 },
    );
  }

  const errors: string[] = [];
  const sets = parseSets(payload.sets, errors) ?? [];
  if (errors.length > 0) {
    return NextResponse.json(
      { error: "Invalid sets payload.", details: errors },
      { status: 400 },
    );
  }

  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) {
    return authResult.response;
  }
  const { supabase } = authResult;

  // Verify match exists and is completed
  const { data: matchRow, error: matchError } = await supabase
    .from("matches")
    .select(
      "match_id, status, winner_team, date_local, time_local, venue, result_recorded_at",
    )
    .eq("match_id", matchId)
    .maybeSingle();

  if (matchError) {
    return NextResponse.json(
      { error: matchError.message || "Failed to load match." },
      { status: 500 },
    );
  }
  if (!matchRow) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  if (matchRow.status !== "completed") {
    return NextResponse.json(
      { error: "Only completed matches can have their score revised." },
      { status: 400 },
    );
  }

  const teams = await loadMatchTeams(supabase, matchId);
  if (!teams.ok) return teams.response;
  const { team1, team2 } = teams;
  const playerIds = teamPlayerIds(team1, team2);

  const eligibility = await checkReviseEligibility(supabase, matchId, playerIds);
  if (!eligibility.ok) {
    return NextResponse.json({ error: eligibility.error }, { status: eligibility.status });
  }

  // Validate sets produce a clear winner
  let team1SetsWon = 0;
  let team2SetsWon = 0;
  for (const set of sets) {
    if (set.team1Games > set.team2Games) team1SetsWon++;
    else team2SetsWon++;
  }
  if (team1SetsWon === team2SetsWon) {
    return NextResponse.json(
      { error: "Sets must produce a clear winner." },
      { status: 400 },
    );
  }

  // --- Snapshot for rollback ---

  const { data: existingSetsRows } = await supabase
    .from("match_sets")
    .select("set_number, team_1_games, team_2_games")
    .eq("match_id", matchId)
    .order("set_number", { ascending: true });

  const { data: existingRatingsRows } = await supabase
    .from("match_player_ratings")
    .select("player_id, match_id, rating_pre, rating_post, result, formula_name")
    .eq("match_id", matchId);

  const { data: predictionRows } = await supabase
    .from("predictions")
    .select("id")
    .eq("match_id", matchId);

  const predictionIds = (predictionRows ?? []).map((p) => p.id as string);

  const { data: predictionResultsRows } = predictionIds.length > 0
    ? await supabase
        .from("prediction_results")
        .select("user_pick_id, was_correct, points_awarded, reward_system_version, prediction_model_version")
        .in("user_pick_id", predictionIds)
    : { data: [] as never[] };

  const setsSnapshot = existingSetsRows ?? [];
  const ratingsSnapshot = existingRatingsRows ?? [];
  const predictionResultsSnapshot = predictionResultsRows ?? [];
  const team1SetsWonSnapshot = team1.sets_won ?? null;
  const team2SetsWonSnapshot = team2.sets_won ?? null;
  const winnerTeamSnapshot = matchRow.winner_team;

  const rollback = async (reason: string) => {
    const rollbackErrors: string[] = [];

    const { error: e1 } = await supabase
      .from("matches")
      .update({ status: "completed", winner_team: winnerTeamSnapshot })
      .eq("match_id", matchId);
    if (e1) rollbackErrors.push(e1.message);

    const { error: e2 } = await supabase
      .from("match_sets")
      .delete()
      .eq("match_id", matchId);
    if (e2) rollbackErrors.push(e2.message);

    if (setsSnapshot.length > 0) {
      const { error: e3 } = await supabase.from("match_sets").insert(
        setsSnapshot.map((s) => ({
          match_id: matchId,
          set_number: s.set_number,
          team_1_games: s.team_1_games,
          team_2_games: s.team_2_games,
        })),
      );
      if (e3) rollbackErrors.push(e3.message);
    }

    const { error: e4 } = await supabase
      .from("match_teams")
      .update({ sets_won: team1SetsWonSnapshot })
      .eq("uuid", team1.uuid);
    if (e4) rollbackErrors.push(e4.message);

    const { error: e5 } = await supabase
      .from("match_teams")
      .update({ sets_won: team2SetsWonSnapshot })
      .eq("uuid", team2.uuid);
    if (e5) rollbackErrors.push(e5.message);

    const { error: e6 } = await supabase
      .from("match_player_ratings")
      .delete()
      .eq("match_id", matchId);
    if (e6) rollbackErrors.push(e6.message);

    if (ratingsSnapshot.length > 0) {
      const { error: e7 } = await supabase
        .from("match_player_ratings")
        .insert(ratingsSnapshot);
      if (e7) rollbackErrors.push(e7.message);
    }

    if (predictionResultsSnapshot.length > 0) {
      const { error: e8 } = await supabase
        .from("prediction_results")
        .delete()
        .in("user_pick_id", predictionResultsSnapshot.map((r) => r.user_pick_id));
      if (e8) rollbackErrors.push(e8.message);

      const { error: e9 } = await supabase
        .from("prediction_results")
        .insert(predictionResultsSnapshot);
      if (e9) rollbackErrors.push(e9.message);
    }

    return NextResponse.json({ error: reason, rollbackErrors }, { status: 500 });
  };

  // --- Teardown ---

  // 1. Delete prediction_results (before other teardown; if this fails, DB is still clean)
  if (predictionIds.length > 0) {
    const { error: deletePredResultsError } = await supabase
      .from("prediction_results")
      .delete()
      .in("user_pick_id", predictionIds);
    if (deletePredResultsError) {
      return NextResponse.json(
        { error: deletePredResultsError.message || "Failed to clear prediction results." },
        { status: 500 },
      );
    }
  }

  // 2. Delete match_player_ratings
  const { error: deleteRatingsError } = await supabase
    .from("match_player_ratings")
    .delete()
    .eq("match_id", matchId);
  if (deleteRatingsError) {
    return rollback(deleteRatingsError.message || "Failed to clear existing ratings.");
  }

  // 3. Delete match_sets
  const { error: deleteSetsError } = await supabase
    .from("match_sets")
    .delete()
    .eq("match_id", matchId);
  if (deleteSetsError) {
    return rollback(deleteSetsError.message || "Failed to clear existing sets.");
  }

  // 4. Reset match_teams.sets_won
  const { error: team1ResetError } = await supabase
    .from("match_teams")
    .update({ sets_won: null })
    .eq("uuid", team1.uuid);
  if (team1ResetError) {
    return rollback(team1ResetError.message || "Failed to reset team 1 sets won.");
  }

  const { error: team2ResetError } = await supabase
    .from("match_teams")
    .update({ sets_won: null })
    .eq("uuid", team2.uuid);
  if (team2ResetError) {
    return rollback(team2ResetError.message || "Failed to reset team 2 sets won.");
  }

  // 5. Reset match to scheduled
  const { error: matchResetError } = await supabase
    .from("matches")
    .update({ status: "scheduled", winner_team: null })
    .eq("match_id", matchId);
  if (matchResetError) {
    return rollback(matchResetError.message || "Failed to reset match status.");
  }

  // --- Re-complete ---

  // 6. Resolve pre-match ratings (now that this match's ratings are cleared, resolvePreMatchRatings
  //    finds each player's most recent prior match — giving the same rating_pre as the original completion)
  let preRatingsMap: Map<number, number | null>;
  try {
    preRatingsMap = await resolvePreMatchRatings(supabase, matchId, playerIds);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return rollback(msg || "Failed to resolve pre-match ratings.");
  }

  const missingPreRatingPlayers = playerIds.filter((id) => (preRatingsMap.get(id) ?? null) === null);
  if (missingPreRatingPlayers.length > 0) {
    return rollback(
      `Missing prior ratings for players: ${missingPreRatingPlayers.join(", ")}. Cannot re-complete match.`,
    );
  }

  // 7. Calculate ratings with new sets
  const calculation = calculateRatings(
    {
      sets,
      team1: {
        player1: {
          playerId: team1.player_1_id,
          preMatchRating: preRatingsMap.get(team1.player_1_id) as number,
        },
        player2: {
          playerId: team1.player_2_id,
          preMatchRating: preRatingsMap.get(team1.player_2_id) as number,
        },
      },
      team2: {
        player1: {
          playerId: team2.player_1_id,
          preMatchRating: preRatingsMap.get(team2.player_1_id) as number,
        },
        player2: {
          playerId: team2.player_2_id,
          preMatchRating: preRatingsMap.get(team2.player_2_id) as number,
        },
      },
    },
    "v3",
  );

  // 8. Insert new match_sets
  const newSetRows = sets.map((set, i) => ({
    match_id: matchId,
    set_number: i + 1,
    team_1_games: set.team1Games,
    team_2_games: set.team2Games,
  }));

  const { error: insertSetsError } = await supabase
    .from("match_sets")
    .insert(newSetRows);
  if (insertSetsError) {
    return rollback(insertSetsError.message || "Failed to insert new sets.");
  }

  // 9. Update match_teams.sets_won
  const { error: team1UpdateError } = await supabase
    .from("match_teams")
    .update({ sets_won: calculation.team1SetsWon })
    .eq("uuid", team1.uuid);
  if (team1UpdateError) {
    return rollback(team1UpdateError.message || "Failed to update team 1 sets won.");
  }

  const { error: team2UpdateError } = await supabase
    .from("match_teams")
    .update({ sets_won: calculation.team2SetsWon })
    .eq("uuid", team2.uuid);
  if (team2UpdateError) {
    return rollback(team2UpdateError.message || "Failed to update team 2 sets won.");
  }

  // 10. Insert new match_player_ratings
  const ratingRows = calculation.ratings.map((r) => ({
    player_id: r.playerId,
    match_id: matchId,
    rating_pre: r.ratingPre,
    rating_post: r.ratingPost,
    result: r.team === calculation.winnerTeam ? "win" : "loss",
    formula_name: "v3",
  }));

  const { data: insertedRatings, error: insertRatingsError } = await supabase
    .from("match_player_ratings")
    .insert(ratingRows)
    .select("rating_id, player_id, match_id, rating_pre, rating_post, result, formula_name");

  if (insertRatingsError) {
    return rollback(insertRatingsError.message || "Failed to insert revised ratings.");
  }

  // 11. Mark match as completed with new winner
  const { error: matchCompleteError } = await supabase
    .from("matches")
    .update({ status: "completed", winner_team: calculation.winnerTeam })
    .eq("match_id", matchId);
  if (matchCompleteError) {
    return rollback(matchCompleteError.message || "Failed to mark match as completed.");
  }

  // The match→ledger trigger has run; read it back to confirm the ledger is synced.
  const ledgerEvents = await readLedgerEventsForMatch(supabase, matchId);

  // --- Post-complete (non-fatal) ---

  // The match keeps its original ledger anchor across a revision, so a changed rating_post can
  // orphan whatever each player played next. The eligibility check above normally rules that out;
  // this is the belt-and-braces pass for the cases it can't see (e.g. a rating row edited by hand).
  const resultRecordedAt =
    (matchRow.result_recorded_at as string | null) ?? null;
  let reanchorWarnings: string[] = [];
  try {
    const reanchorReport = await reanchorPlayerChainsAfter(supabase, {
      pivotAt: resultRecordedAt,
      playerIds,
    });
    reanchorWarnings = reanchorReport.warnings;
  } catch (err) {
    console.error("[ratings] Failed to re-anchor chains after revise:", err);
    reanchorWarnings = [
      "Match revised, but failed to re-anchor the players' rating chains.",
    ];
  }

  // 12. Re-resolve predictions against the new winner
  await resolveMatchPredictions(supabase, matchId, { force: true })
    .catch((err) => console.error("[predictions] revise re-resolve failed:", err));

  // 13. Notify players of the revised result
  const { data: playerRows } = await supabase
    .from("players")
    .select("player_id, name, nickname, email, is_notifications_subscribed")
    .in("player_id", playerIds);

  if (playerRows && playerRows.length === 4) {
    const byId = new Map(playerRows.map((p) => [p.player_id as number, p]));
    const toPlayerInfo = (id: number) => ({
      player_id: id,
      name: (byId.get(id)?.name as string | null) ?? null,
      nickname: (byId.get(id)?.nickname as string | null) ?? null,
      email: (byId.get(id)?.email as string | null) ?? null,
      is_notifications_subscribed:
        (byId.get(id)?.is_notifications_subscribed as boolean | null) ?? null,
    });

    await notifyMatchCompleted({
      matchId,
      dateLocal: (matchRow.date_local as string | null) ?? null,
      timeLocal: (matchRow.time_local as string | null) ?? null,
      venue: (matchRow.venue as string | null) ?? null,
      team1Players: [toPlayerInfo(team1.player_1_id), toPlayerInfo(team1.player_2_id)],
      team2Players: [toPlayerInfo(team2.player_1_id), toPlayerInfo(team2.player_2_id)],
      sets: newSetRows.map((s) => ({
        team_1_games: s.team_1_games,
        team_2_games: s.team_2_games,
      })),
      ratings: (insertedRatings ?? []).map((r) => ({
        player_id: r.player_id as number,
        rating_pre: r.rating_pre as number,
        rating_post: r.rating_post as number,
        result: r.result as "win" | "loss",
      })),
      winnerTeam: calculation.winnerTeam as 1 | 2,
    }).catch((err) => console.error("[email] notifyMatchCompleted (revise) failed:", err));
  }

  return NextResponse.json(
    {
      matchId,
      winnerTeam: calculation.winnerTeam,
      setsWon: {
        team1: calculation.team1SetsWon,
        team2: calculation.team2SetsWon,
      },
      ratings: insertedRatings ?? [],
      ledgerEvents,
      message: "Match score revised and ratings recalculated.",
      warnings: reanchorWarnings.length > 0 ? reanchorWarnings : undefined,
    },
    { status: 200 },
  );
}
