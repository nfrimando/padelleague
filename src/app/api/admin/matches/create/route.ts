import { NextResponse } from "next/server";
import {
  getAuthorizedAdminClient,
  isRecord,
  normalizeOptionalPositiveInteger,
  normalizeOptionalString,
  normalizeRequiredPositiveInteger,
} from "@/app/api/admin/_lib/auth";
import { notifyMatchScheduled } from "@/lib/email/notifications/matchScheduled";
import { isMatchType, MATCH_TYPES, parseSets, winnerOfSets, type SetScoreInput } from "../_lib/matchInput";
import { loadEventName, loadMatchTeams, loadPlayerInfos } from "../_lib/matchTeams";
import { recordMatchResult } from "../_lib/recordResult";

type TeamInput = { player1Id: number; player2Id: number };

type CreateMatchRequest = {
  eventId: number | null;
  dateLocal: string | null;
  timeLocal: string | null;
  venue: string | null;
  type: string;
  youtubeLink: string | null;
  team1: TeamInput;
  team2: TeamInput;
  // Present when the match was already played: it is created and completed in one request.
  sets?: SetScoreInput[];
};

function validatePayload(
  payload: unknown,
): { valid: true; value: CreateMatchRequest } | { valid: false; errors: string[] } {
  if (!isRecord(payload)) return { valid: false, errors: ["Body must be a JSON object."] };
  const errors: string[] = [];

  const eventId = normalizeOptionalPositiveInteger(payload.eventId);
  if (payload.eventId !== undefined && payload.eventId !== null && payload.eventId !== "" && eventId === null) {
    errors.push("eventId must be a positive integer or null.");
  }

  const type = normalizeOptionalString(payload.type);
  if (!type) errors.push("type is required.");
  else if (!isMatchType(type)) errors.push(`type must be one of ${MATCH_TYPES.join(", ")}.`);

  const validateTeam = (label: string, value: unknown): TeamInput | null => {
    if (!isRecord(value)) {
      errors.push(`${label} is required.`);
      return null;
    }
    const player1Id = normalizeRequiredPositiveInteger(value.player1Id);
    const player2Id = normalizeRequiredPositiveInteger(value.player2Id);
    if (player1Id === null || player2Id === null) {
      errors.push(`${label} needs two players.`);
      return null;
    }
    return { player1Id, player2Id };
  };
  const team1 = validateTeam("team1", payload.team1);
  const team2 = validateTeam("team2", payload.team2);
  if (team1 && team2) {
    const unique = new Set([team1.player1Id, team1.player2Id, team2.player1Id, team2.player2Id]);
    if (unique.size !== 4) errors.push("All four players must be different.");
  }

  const sets = parseSets(payload.sets, errors);
  if (sets && !winnerOfSets(sets)) errors.push("The sets must produce a clear winner.");

  if (errors.length > 0 || !team1 || !team2 || !type) return { valid: false, errors };

  return {
    valid: true,
    value: {
      eventId,
      dateLocal: normalizeOptionalString(payload.dateLocal),
      timeLocal: normalizeOptionalString(payload.timeLocal),
      venue: normalizeOptionalString(payload.venue),
      type,
      youtubeLink: normalizeOptionalString(payload.youtubeLink),
      team1,
      team2,
      sets,
    },
  };
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const validation = validatePayload(payload);
  if (!validation.valid) {
    return NextResponse.json(
      { error: "Invalid request payload.", details: validation.errors },
      { status: 400 },
    );
  }
  const input = validation.value;

  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;
  const { supabase } = authResult;

  const playerIds = [input.team1.player1Id, input.team1.player2Id, input.team2.player1Id, input.team2.player2Id];
  const { data: players, error: playersError } = await supabase
    .from("players")
    .select("player_id")
    .in("player_id", playerIds);
  if (playersError) {
    return NextResponse.json({ error: playersError.message || "Failed to validate players." }, { status: 500 });
  }
  if ((players ?? []).length !== 4) {
    return NextResponse.json({ error: "One or more selected players do not exist." }, { status: 400 });
  }

  const { data: createdMatch, error: createMatchError } = await supabase
    .from("matches")
    .insert({
      event_id: input.eventId,
      date_local: input.dateLocal,
      time_local: input.timeLocal,
      venue: input.venue,
      type: input.type,
      youtube_link: input.youtubeLink,
      status: "scheduled",
      winner_team: null,
    })
    .select("match_id,status,event_id,date_local,time_local,venue,type")
    .maybeSingle();
  if (createMatchError || !createdMatch) {
    return NextResponse.json({ error: createMatchError?.message || "Failed to create match." }, { status: 500 });
  }
  const matchId = createdMatch.match_id as number;

  const { error: createTeamsError } = await supabase.from("match_teams").insert([
    { match_id: matchId, team_number: 1, player_1_id: input.team1.player1Id, player_2_id: input.team1.player2Id, sets_won: null },
    { match_id: matchId, team_number: 2, player_1_id: input.team2.player1Id, player_2_id: input.team2.player2Id, sets_won: null },
  ]);
  if (createTeamsError) {
    const { error: rollbackError } = await supabase.from("matches").delete().eq("match_id", matchId);
    return NextResponse.json(
      {
        error: createTeamsError.message || "Failed to create match teams.",
        rollbackError: rollbackError?.message ?? null,
      },
      { status: 500 },
    );
  }

  // Already played: complete it now. Players get the result email, not a "scheduled" one.
  if (input.sets) {
    const teams = await loadMatchTeams(supabase, matchId);
    if (!teams.ok) return teams.response;
    const result = await recordMatchResult(supabase, {
      matchId,
      team1: teams.team1,
      team2: teams.team2,
      sets: input.sets,
      matchUpdates: {},
      meta: { date_local: input.dateLocal, time_local: input.timeLocal, venue: input.venue },
    });
    if (!result.ok) {
      // The match exists as scheduled; the admin can enter the result from the list.
      const body = (await result.json()) as { error?: string };
      return NextResponse.json(
        {
          matchId,
          error: `Match created as scheduled, but the result failed: ${body.error ?? "unknown error"}`,
        },
        { status: result.status },
      );
    }
    return result;
  }

  let emails = null;
  const playerInfos = await loadPlayerInfos(
    supabase,
    { player_1_id: input.team1.player1Id, player_2_id: input.team1.player2Id },
    { player_1_id: input.team2.player1Id, player_2_id: input.team2.player2Id },
  );
  if (playerInfos) {
    emails = await notifyMatchScheduled({
      matchId,
      dateLocal: createdMatch.date_local ?? null,
      timeLocal: createdMatch.time_local ?? null,
      venue: createdMatch.venue ?? null,
      matchType: createdMatch.type ?? null,
      eventName: await loadEventName(supabase, createdMatch.event_id as number | null),
      ...playerInfos,
    }).catch((err) => {
      console.error("[email] notifyMatchScheduled failed:", err);
      return null;
    });
  }

  return NextResponse.json(
    { matchId, match: createdMatch, message: "Match scheduled.", emails },
    { status: 201 },
  );
}
