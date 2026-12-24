import { NextResponse } from "next/server";
import {
  getAuthorizedAdminClient,
  isRecord,
  normalizeOptionalPositiveInteger,
  normalizeOptionalString,
  normalizeRequiredPositiveInteger,
} from "@/app/api/admin/_lib/auth";
import { isMatchType, MATCH_TYPES, parseSets, winnerOfSets, type SetScoreInput } from "../../_lib/matchInput";
import { loadMatchTeams, teamPlayerIds } from "../../_lib/matchTeams";
import { recordForfeit, recordMatchResult, sendMatchUpdatedEmail } from "../../_lib/recordResult";
import { clearMatchResult, closeOpenReport } from "../../_lib/reports";

type MatchStatus = "scheduled" | "completed" | "forfeit" | "cancelled";
const MATCH_STATUSES: MatchStatus[] = ["scheduled", "completed", "forfeit", "cancelled"];

type UpdateMatchRequest = {
  status: MatchStatus;
  eventId?: number | null;
  dateLocal?: string | null;
  timeLocal?: string | null;
  venue?: string | null;
  type?: string | null;
  youtubeLink?: string | null;
  sets?: SetScoreInput[];
  forfeitWinnerTeam?: 1 | 2;
};

function optional<T>(payload: Record<string, unknown>, key: string, map: (v: unknown) => T) {
  return payload[key] === undefined ? undefined : map(payload[key]);
}

function validatePayload(
  payload: unknown,
): { valid: true; value: UpdateMatchRequest } | { valid: false; errors: string[] } {
  if (!isRecord(payload)) return { valid: false, errors: ["Body must be a JSON object."] };
  const errors: string[] = [];

  const status = (payload.status ?? "completed") as MatchStatus;
  if (!MATCH_STATUSES.includes(status)) {
    errors.push(`status must be one of ${MATCH_STATUSES.join(", ")}.`);
  }

  if (
    payload.eventId !== undefined &&
    payload.eventId !== null &&
    payload.eventId !== "" &&
    normalizeOptionalPositiveInteger(payload.eventId) === null
  ) {
    errors.push("eventId must be a positive integer or null.");
  }

  const type = normalizeOptionalString(payload.type);
  if (type && !isMatchType(type)) errors.push(`type must be one of ${MATCH_TYPES.join(", ")}.`);

  const sets = parseSets(payload.sets, errors);
  if (status === "completed" && sets && !winnerOfSets(sets)) {
    errors.push("Completed matches must have a clear winner.");
  }
  if (status === "forfeit" && payload.forfeitWinnerTeam !== 1 && payload.forfeitWinnerTeam !== 2) {
    errors.push("forfeitWinnerTeam must be 1 or 2 when status is forfeit.");
  }

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    value: {
      status,
      eventId: optional(payload, "eventId", normalizeOptionalPositiveInteger),
      dateLocal: optional(payload, "dateLocal", normalizeOptionalString),
      timeLocal: optional(payload, "timeLocal", normalizeOptionalString),
      venue: optional(payload, "venue", normalizeOptionalString),
      type: optional(payload, "type", normalizeOptionalString),
      youtubeLink: optional(payload, "youtubeLink", normalizeOptionalString),
      sets,
      forfeitWinnerTeam: status === "forfeit" ? (payload.forfeitWinnerTeam as 1 | 2) : undefined,
    },
  };
}

/**
 * Changes a match's status and/or details.
 * - `completed` + `sets`: records the result (ratings, emails, predictions).
 * - `completed` without `sets`: details-only edit of a finished match.
 * - `forfeit`: 6-0 6-0 to `forfeitWinnerTeam`, no rating change.
 * - `scheduled` / `cancelled`: details and status; players get an "updated" email. On a completed or
 *   forfeit match this undoes the result first (sets, ratings, predictions; chains re-anchored).
 * Recording a result confirms the match's open member report; forfeit or cancel withdraws it.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const matchId = normalizeRequiredPositiveInteger((await params).matchId);
  if (matchId === null) {
    return NextResponse.json({ error: "matchId must be a positive integer." }, { status: 400 });
  }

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
  const update = validation.value;

  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;
  const { supabase, userId } = authResult;
  const reviewer = { adminUserId: userId };

  const { data: matchRow, error: matchError } = await supabase
    .from("matches")
    .select("match_id,status,date_local,time_local,venue,type,event_id")
    .eq("match_id", matchId)
    .maybeSingle();
  if (matchError) {
    return NextResponse.json({ error: matchError.message || "Failed to load match." }, { status: 500 });
  }
  if (!matchRow) return NextResponse.json({ error: "Match not found." }, { status: 404 });

  const teams = await loadMatchTeams(supabase, matchId);
  if (!teams.ok) return teams.response;
  const { team1, team2 } = teams;

  const detailUpdates: Record<string, unknown> = {};
  if (update.eventId !== undefined) detailUpdates.event_id = update.eventId;
  if (update.dateLocal !== undefined) detailUpdates.date_local = update.dateLocal;
  if (update.timeLocal !== undefined) detailUpdates.time_local = update.timeLocal;
  if (update.venue !== undefined) detailUpdates.venue = update.venue;
  if (update.type !== undefined) detailUpdates.type = update.type;
  if (update.youtubeLink !== undefined) detailUpdates.youtube_link = update.youtubeLink;

  // The match as it reads after this update, for emails.
  const meta = {
    event_id: update.eventId !== undefined ? update.eventId : matchRow.event_id,
    date_local: update.dateLocal !== undefined ? update.dateLocal : matchRow.date_local,
    time_local: update.timeLocal !== undefined ? update.timeLocal : matchRow.time_local,
    venue: update.venue !== undefined ? update.venue : matchRow.venue,
    type: update.type !== undefined ? update.type : matchRow.type,
  };

  if (update.status === "completed") {
    if (update.sets) {
      return recordMatchResult(supabase, {
        matchId,
        team1,
        team2,
        sets: update.sets,
        matchUpdates: detailUpdates,
        meta,
        reviewer,
      });
    }
    // Details-only edit of a finished match. Never flips a non-completed match to completed
    // without a result.
    if (matchRow.status !== "completed") {
      return NextResponse.json(
        { error: "Enter the set scores to complete this match." },
        { status: 400 },
      );
    }
    const { error } = await supabase.from("matches").update(detailUpdates).eq("match_id", matchId);
    if (error) {
      return NextResponse.json({ error: error.message || "Failed to update match." }, { status: 500 });
    }
    return NextResponse.json({ matchId, message: "Match updated." }, { status: 200 });
  }

  if (update.status === "forfeit") {
    // A forfeit carries no rating change, so a rated result it replaces is undone first.
    if (matchRow.status === "completed") {
      const cleared = await clearMatchResult(supabase, matchId, teamPlayerIds(team1, team2));
      if (!cleared.ok) return NextResponse.json({ error: cleared.error }, { status: 500 });
    }
    return recordForfeit(supabase, {
      matchId,
      team1,
      team2,
      winnerTeam: update.forfeitWinnerTeam as 1 | 2,
      matchUpdates: detailUpdates,
      meta,
      reviewer,
    });
  }

  // Back to scheduled (or cancelled) from a recorded result: undo the result first.
  let warnings: string[] = [];
  if (matchRow.status === "completed" || matchRow.status === "forfeit") {
    const cleared = await clearMatchResult(supabase, matchId, teamPlayerIds(team1, team2));
    if (!cleared.ok) return NextResponse.json({ error: cleared.error }, { status: 500 });
    warnings = cleared.warnings;
  }
  if (update.status === "cancelled") await closeOpenReport(matchId, "withdrawn", reviewer);

  const { data: updated, error: updateError } = await supabase
    .from("matches")
    .update({ ...detailUpdates, status: update.status, winner_team: null })
    .eq("match_id", matchId)
    .select("match_id")
    .maybeSingle();
  if (updateError || !updated) {
    return NextResponse.json(
      { error: updateError?.message || "Failed to update match." },
      { status: 500 },
    );
  }

  const emails = await sendMatchUpdatedEmail(supabase, { matchId, team1, team2, meta });
  return NextResponse.json(
    { matchId, message: "Match updated.", emails, warnings: warnings.length > 0 ? warnings : undefined },
    { status: 200 },
  );
}
