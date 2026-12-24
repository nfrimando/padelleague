import {
  isMatchType,
  MATCH_TYPES,
  parseSets,
  winnerOfSets,
  type MatchType,
  type SetScoreInput,
} from "@/app/api/admin/matches/_lib/matchInput";

/**
 * Rules for matches members create and score themselves (maker–checker): the creator plays in it,
 * any of the four posts the score, and only the other team (or an admin) confirms it.
 */

/** How far back a member may log a match, and how far ahead schedule one. */
export const MEMBER_MATCH_PAST_DAYS = 30;
export const MEMBER_MATCH_FUTURE_DAYS = 60;
export const VENUE_MAX_LENGTH = 80;

export type Lineup = { team1: [number, number]; team2: [number, number] };

export type MemberMatchInput = {
  lineup: Lineup;
  dateLocal: string;
  timeLocal: string | null;
  venue: string | null;
  eventId: number | null;
  /** Only used with an event; a standalone match is always a duel. */
  type: MatchType;
  /** Present when the match was already played: posted as a score for the opponents to confirm. */
  sets?: SetScoreInput[];
};

/** The team (1 or 2) a player is on, or null when they aren't in the match. */
export function teamOfPlayer(lineup: Lineup, playerId: number): 1 | 2 | null {
  if (lineup.team1.includes(playerId)) return 1;
  if (lineup.team2.includes(playerId)) return 2;
  return null;
}

/** Only the team that did not post the score may confirm or dispute it. */
export function canReviewReport(lineup: Lineup, reportedTeam: 1 | 2, playerId: number): boolean {
  const team = teamOfPlayer(lineup, playerId);
  return team !== null && team !== reportedTeam;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function positiveInt(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
}

function team(value: unknown): [number, number] | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const a = positiveInt(v.player1Id);
  const b = positiveInt(v.player2Id);
  return a && b ? [a, b] : null;
}

/** Validates a POST /api/matches body for `callerId`. `today` is Manila's YYYY-MM-DD. */
export function validateMemberMatch(
  payload: unknown,
  { callerId, today }: { callerId: number; today: string },
): { ok: true; value: MemberMatchInput } | { ok: false; errors: string[] } {
  if (typeof payload !== "object" || payload === null) {
    return { ok: false, errors: ["Body must be a JSON object."] };
  }
  const p = payload as Record<string, unknown>;
  const errors: string[] = [];

  const team1 = team(p.team1);
  const team2 = team(p.team2);
  if (!team1 || !team2) errors.push("Pick all four players.");
  const lineup = team1 && team2 ? { team1, team2 } : null;
  if (lineup) {
    if (new Set([...lineup.team1, ...lineup.team2]).size !== 4) {
      errors.push("All four players must be different.");
    } else if (teamOfPlayer(lineup, callerId) === null) {
      errors.push("You can only add matches you play in.");
    }
  }

  const dateLocal = typeof p.dateLocal === "string" ? p.dateLocal.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateLocal) || Number.isNaN(Date.parse(dateLocal))) {
    errors.push("Pick the match date.");
  } else if (dateLocal < addDays(today, -MEMBER_MATCH_PAST_DAYS)) {
    errors.push(`Matches older than ${MEMBER_MATCH_PAST_DAYS} days go through an organizer.`);
  } else if (dateLocal > addDays(today, MEMBER_MATCH_FUTURE_DAYS)) {
    errors.push(`Schedule at most ${MEMBER_MATCH_FUTURE_DAYS} days ahead.`);
  }

  const rawTime = typeof p.timeLocal === "string" ? p.timeLocal.trim() : "";
  if (rawTime && !/^\d{2}:\d{2}(:\d{2})?$/.test(rawTime)) errors.push("Time must be HH:MM.");

  const venue = typeof p.venue === "string" ? p.venue.trim() : "";
  if (venue.length > VENUE_MAX_LENGTH) errors.push("Venue name is too long.");

  const eventId =
    p.eventId === undefined || p.eventId === null || p.eventId === "" ? null : positiveInt(p.eventId);
  if (eventId === null && p.eventId !== undefined && p.eventId !== null && p.eventId !== "") {
    errors.push("Unknown event.");
  }

  let type: MatchType = "duel";
  if (eventId !== null && p.type !== undefined && p.type !== null && p.type !== "") {
    if (isMatchType(p.type)) type = p.type;
    else errors.push(`Type must be one of ${MATCH_TYPES.join(", ")}.`);
  }

  const sets = p.sets === undefined || p.sets === null ? undefined : parseSets(p.sets, errors);
  if (sets) {
    if (!winnerOfSets(sets)) errors.push("The sets must produce a clear winner.");
    if (dateLocal && dateLocal > today) errors.push("You can post a score once the match is played.");
  }

  if (errors.length > 0 || !lineup) return { ok: false, errors };
  return {
    ok: true,
    value: {
      lineup,
      dateLocal,
      timeLocal: rawTime || null,
      venue: venue || null,
      eventId,
      type,
      sets,
    },
  };
}

/** Validates a posted score (`{ sets }`): at least one set and a clear winner. */
export function validateReportedSets(
  payload: unknown,
): { ok: true; sets: SetScoreInput[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const raw = typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>).sets : undefined;
  const sets = parseSets(raw ?? [], errors);
  if (sets && !winnerOfSets(sets)) errors.push("The sets must produce a clear winner.");
  if (errors.length > 0 || !sets) return { ok: false, errors };
  return { ok: true, sets };
}
