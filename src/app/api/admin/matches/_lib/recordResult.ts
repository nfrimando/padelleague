import { NextResponse } from "next/server";
import type { AdminSupabaseClient } from "@/app/api/admin/_lib/auth";
import { readLedgerEventsForMatch } from "@/app/api/admin/_lib/ledger";
import { calculateRatings } from "@/lib/ratingCalculator";
import { reanchorPlayerChainsAfter } from "@/lib/ratings/reanchorChain";
import { resolvePreMatchRatings } from "@/lib/resolvePreMatchRatings";
import { notifyMatchCompleted } from "@/lib/email/notifications/matchCompleted";
import { notifyMatchUpdated } from "@/lib/email/notifications/matchUpdated";
import { resolveMatchPredictions } from "@/lib/predictions/resolveMatchPredictions";
import type { SetScoreInput } from "./matchInput";
import { loadEventName, loadPlayerInfos, teamPlayerIds, type TeamRow } from "./matchTeams";
import { closeOpenReport, type Reviewer } from "./reports";

type MatchMeta = {
  event_id: number | null;
  date_local: string | null;
  time_local: string | null;
  venue: string | null;
  type: string | null;
};

/**
 * Completes a match with set scores: writes sets, sets_won, winner and v3 ratings (the ledger trigger
 * mirrors them), re-anchors later rating chains, emails the players and resolves predictions.
 * Every write before the ratings insert is rolled back on failure.
 *
 * `matchUpdates` are extra `matches` columns saved in the same update (status, details).
 * `meta` is the match as it will read afterwards, for the email.
 * `reviewer` is who confirmed it: the match's open member report (if any) is closed as confirmed.
 */
export async function recordMatchResult(
  supabase: AdminSupabaseClient,
  args: {
    matchId: number;
    team1: TeamRow;
    team2: TeamRow;
    sets: SetScoreInput[];
    matchUpdates: Record<string, unknown>;
    meta: Pick<MatchMeta, "date_local" | "time_local" | "venue">;
    reviewer?: Reviewer;
  },
): Promise<NextResponse> {
  const { matchId, team1, team2, sets, matchUpdates, meta, reviewer } = args;

  const { data: snapshotRow, error: snapshotError } = await supabase
    .from("matches")
    .select("status,event_id,date_local,time_local,venue,type,winner_team")
    .eq("match_id", matchId)
    .maybeSingle();
  if (snapshotError || !snapshotRow) {
    return NextResponse.json(
      { error: snapshotError?.message || "Failed to snapshot current match before update." },
      { status: 500 },
    );
  }

  const { data: existingSets, error: existingSetsError } = await supabase
    .from("match_sets")
    .select("set_number,team_1_games,team_2_games")
    .eq("match_id", matchId)
    .order("set_number", { ascending: true });
  if (existingSetsError) {
    return NextResponse.json(
      { error: existingSetsError.message || "Failed to snapshot existing sets." },
      { status: 500 },
    );
  }

  const { data: existingRatings, error: existingRatingsError } = await supabase
    .from("match_player_ratings")
    .select("player_id,match_id,rating_pre,rating_post,result,formula_name")
    .eq("match_id", matchId)
    .eq("formula_name", "v3");
  if (existingRatingsError) {
    return NextResponse.json(
      { error: existingRatingsError.message || "Failed to snapshot existing v3 ratings." },
      { status: 500 },
    );
  }

  const setsSnapshot = existingSets ?? [];
  const ratingsSnapshot = existingRatings ?? [];

  const rollback = async (reason: string) => {
    const rollbackErrors: string[] = [];
    const push = (e: { message: string } | null) => {
      if (e) rollbackErrors.push(e.message);
    };

    push(
      (
        await supabase
          .from("matches")
          .update({
            status: snapshotRow.status,
            event_id: snapshotRow.event_id,
            date_local: snapshotRow.date_local,
            time_local: snapshotRow.time_local,
            venue: snapshotRow.venue,
            type: snapshotRow.type,
            winner_team: snapshotRow.winner_team,
          })
          .eq("match_id", matchId)
      ).error,
    );
    push((await supabase.from("match_sets").delete().eq("match_id", matchId)).error);
    if (setsSnapshot.length > 0) {
      push(
        (
          await supabase
            .from("match_sets")
            .insert(setsSnapshot.map((s) => ({ match_id: matchId, ...s })))
        ).error,
      );
    }
    push((await supabase.from("match_teams").update({ sets_won: team1.sets_won }).eq("uuid", team1.uuid)).error);
    push((await supabase.from("match_teams").update({ sets_won: team2.sets_won }).eq("uuid", team2.uuid)).error);
    push(
      (
        await supabase
          .from("match_player_ratings")
          .delete()
          .eq("match_id", matchId)
          .eq("formula_name", "v3")
      ).error,
    );
    if (ratingsSnapshot.length > 0) {
      push((await supabase.from("match_player_ratings").insert(ratingsSnapshot)).error);
    }

    return NextResponse.json({ error: reason, rollbackErrors }, { status: 500 });
  };

  const playerIds = teamPlayerIds(team1, team2);
  const preRatingsMap = await resolvePreMatchRatings(supabase, matchId, playerIds);
  const missing = playerIds.filter((id) => (preRatingsMap.get(id) ?? null) === null);
  if (missing.length > 0) {
    return NextResponse.json(
      {
        error:
          "Missing prior ratings for one or more players. Seed ratings before completing this match.",
        missingPlayerIds: missing,
      },
      { status: 400 },
    );
  }
  const pre = (id: number) => preRatingsMap.get(id) as number;

  const calculation = calculateRatings(
    {
      sets,
      team1: {
        player1: { playerId: team1.player_1_id, preMatchRating: pre(team1.player_1_id) },
        player2: { playerId: team1.player_2_id, preMatchRating: pre(team1.player_2_id) },
      },
      team2: {
        player1: { playerId: team2.player_1_id, preMatchRating: pre(team2.player_1_id) },
        player2: { playerId: team2.player_2_id, preMatchRating: pre(team2.player_2_id) },
      },
    },
    "v3",
  );

  const { data: updatedMatch, error: matchUpdateError } = await supabase
    .from("matches")
    .update({ ...matchUpdates, status: "completed", winner_team: calculation.winnerTeam })
    .eq("match_id", matchId)
    .select("match_id")
    .maybeSingle();
  if (matchUpdateError || !updatedMatch) {
    return NextResponse.json(
      {
        error:
          matchUpdateError?.message ||
          "Failed to update match. Ensure admin write permissions are configured.",
      },
      { status: 500 },
    );
  }

  const { error: deleteSetsError } = await supabase.from("match_sets").delete().eq("match_id", matchId);
  if (deleteSetsError) return rollback(deleteSetsError.message || "Failed to clear existing sets.");

  const setRows = sets.map((set, index) => ({
    match_id: matchId,
    set_number: index + 1,
    team_1_games: set.team1Games,
    team_2_games: set.team2Games,
  }));
  const { error: insertSetsError } = await supabase.from("match_sets").insert(setRows);
  if (insertSetsError) return rollback(insertSetsError.message || "Failed to insert match sets.");

  for (const [team, setsWon] of [
    [team1, calculation.team1SetsWon],
    [team2, calculation.team2SetsWon],
  ] as const) {
    const { data, error } = await supabase
      .from("match_teams")
      .update({ sets_won: setsWon })
      .eq("uuid", team.uuid)
      .select("uuid")
      .maybeSingle();
    if (error || !data) {
      return rollback(
        error?.message ||
          `Failed to update team ${team.team_number} sets won. Ensure admin write permissions are configured.`,
      );
    }
  }

  const { error: deleteRatingsError } = await supabase
    .from("match_player_ratings")
    .delete()
    .eq("match_id", matchId)
    .eq("formula_name", "v3");
  if (deleteRatingsError) {
    return rollback(deleteRatingsError.message || "Failed to clear existing v3 ratings.");
  }

  const { data: insertedRatings, error: insertRatingsError } = await supabase
    .from("match_player_ratings")
    .insert(
      calculation.ratings.map((r) => ({
        player_id: r.playerId,
        match_id: matchId,
        rating_pre: r.ratingPre,
        rating_post: r.ratingPost,
        result: r.team === calculation.winnerTeam ? "win" : "loss",
        formula_name: "v3",
      })),
    )
    .select("rating_id,player_id,match_id,rating_pre,rating_post,result,formula_name,created_at");
  if (insertRatingsError) {
    return rollback(insertRatingsError.message || "Failed to insert match player ratings.");
  }

  // The match_player_ratings → player_rating_events trigger has already run; read it back so the
  // admin UI can confirm the ledger is synced. Non-fatal: a read failure must not roll back.
  const ledgerEvents = await readLedgerEventsForMatch(supabase, matchId);
  await closeOpenReport(matchId, "confirmed", reviewer);

  // The trigger also stamped matches.result_recorded_at, which is where this match sits in every
  // player's ledger. Normally that's the tail and there is nothing to do; it isn't when a match
  // that was un-completed gets completed again, since the anchor is sticky.
  const { data: anchorRow } = await supabase
    .from("matches")
    .select("result_recorded_at")
    .eq("match_id", matchId)
    .maybeSingle();
  let warnings: string[] = [];
  try {
    const report = await reanchorPlayerChainsAfter(supabase, {
      pivotAt: (anchorRow?.result_recorded_at as string | null) ?? null,
      playerIds,
    });
    warnings = report.warnings;
  } catch (err) {
    console.error("[ratings] Failed to re-anchor chains after completion:", err);
    warnings = ["Match completed, but failed to re-anchor the players' rating chains."];
  }

  const players = await loadPlayerInfos(supabase, team1, team2);
  let emails = null;
  if (players) {
    emails = await notifyMatchCompleted({
      matchId,
      dateLocal: meta.date_local,
      timeLocal: meta.time_local,
      venue: meta.venue,
      ...players,
      sets: setRows.map((s) => ({ team_1_games: s.team_1_games, team_2_games: s.team_2_games })),
      ratings: (insertedRatings ?? []).map((r) => ({
        player_id: r.player_id as number,
        rating_pre: r.rating_pre as number,
        rating_post: r.rating_post as number,
        result: r.result as "win" | "loss",
      })),
      winnerTeam: calculation.winnerTeam as 1 | 2,
    }).catch((err) => {
      console.error("[email] notifyMatchCompleted failed:", err);
      return null;
    });
  }

  await resolveMatchPredictions(supabase, matchId, { force: false }).catch((err) =>
    console.error("[predictions] auto-resolve failed:", err),
  );

  return NextResponse.json(
    {
      matchId,
      winnerTeam: calculation.winnerTeam,
      setsWon: { team1: calculation.team1SetsWon, team2: calculation.team2SetsWon },
      ratings: insertedRatings ?? [],
      ledgerEvents,
      message: "Match completed with sets and v3 ratings.",
      emails,
      warnings: warnings.length > 0 ? warnings : undefined,
    },
    { status: 200 },
  );
}

/** Forfeit: 6-0 6-0 to the winner, no rating change. */
export async function recordForfeit(
  supabase: AdminSupabaseClient,
  args: {
    matchId: number;
    team1: TeamRow;
    team2: TeamRow;
    winnerTeam: 1 | 2;
    matchUpdates: Record<string, unknown>;
    meta: MatchMeta;
    reviewer?: Reviewer;
  },
): Promise<NextResponse> {
  const { matchId, team1, team2, winnerTeam, matchUpdates, meta, reviewer } = args;

  const { data: updated, error: updateError } = await supabase
    .from("matches")
    .update({ ...matchUpdates, status: "forfeit", winner_team: winnerTeam })
    .eq("match_id", matchId)
    .select("match_id")
    .maybeSingle();
  if (updateError || !updated) {
    return NextResponse.json(
      { error: updateError?.message || "Failed to update match." },
      { status: 500 },
    );
  }

  const { error: deleteSetsError } = await supabase.from("match_sets").delete().eq("match_id", matchId);
  if (deleteSetsError) {
    return NextResponse.json(
      { error: deleteSetsError.message || "Failed to clear existing sets for forfeit." },
      { status: 500 },
    );
  }

  const { error: insertSetsError } = await supabase.from("match_sets").insert(
    [1, 2].map((set_number) => ({
      match_id: matchId,
      set_number,
      team_1_games: winnerTeam === 1 ? 6 : 0,
      team_2_games: winnerTeam === 2 ? 6 : 0,
    })),
  );
  if (insertSetsError) {
    return NextResponse.json(
      { error: insertSetsError.message || "Failed to insert forfeit sets." },
      { status: 500 },
    );
  }

  for (const team of [team1, team2]) {
    const { error } = await supabase
      .from("match_teams")
      .update({ sets_won: team.team_number === winnerTeam ? 2 : 0 })
      .eq("uuid", team.uuid);
    if (error) {
      return NextResponse.json(
        { error: error.message || "Failed to update sets won." },
        { status: 500 },
      );
    }
  }

  await closeOpenReport(matchId, "withdrawn", reviewer);
  const emails = await sendMatchUpdatedEmail(supabase, { matchId, team1, team2, meta });

  return NextResponse.json(
    {
      matchId,
      winnerTeam,
      setsWon: { team1: winnerTeam === 1 ? 2 : 0, team2: winnerTeam === 2 ? 2 : 0 },
      message: "Match recorded as forfeit with 6-0 6-0 sets.",
      emails,
    },
    { status: 200 },
  );
}

export async function sendMatchUpdatedEmail(
  supabase: AdminSupabaseClient,
  args: { matchId: number; team1: TeamRow; team2: TeamRow; meta: MatchMeta },
) {
  const { matchId, team1, team2, meta } = args;
  const players = await loadPlayerInfos(supabase, team1, team2);
  if (!players) return null;
  const eventName = await loadEventName(supabase, meta.event_id);
  return notifyMatchUpdated({
    matchId,
    dateLocal: meta.date_local,
    timeLocal: meta.time_local,
    venue: meta.venue,
    matchType: meta.type,
    eventName,
    ...players,
  }).catch((err) => {
    console.error("[email] notifyMatchUpdated failed:", err);
    return null;
  });
}
