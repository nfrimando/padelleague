import type { MatchWithTeams } from "@/lib/types";

/**
 * A light row per match (no teams/sets): enough to filter, order, group by
 * day/month and count. Details are loaded per page via `loadMatchDetails`.
 */
export type IndexedMatch = {
  match_id: number;
  date_local: string | null;
  time_local: string | null;
  event_id: number | null;
  type: string | null;
  status: MatchWithTeams["status"];
  winner_team: number | null;
  venue: string | null;
  /** Court-map venue (`venues.venue_id`), resolved from `venue` by a DB trigger. */
  venue_id: string | null;
};

/** One `match_teams` row reduced to ids. */
export type TeamEntry = {
  match_id: number;
  team_number: number | null;
  player_1_id: string | number | null;
  player_2_id: string | number | null;
};

/** player id → (match id → team number). */
export type PlayerMatchIndex = Map<string, Map<number, number | null>>;

export const INDEX_MATCH_COLUMNS =
  "match_id, date_local, time_local, event_id, type, status, winner_team, venue, venue_id";

export type MatchFilter = {
  event: number | null;
  type: string | null;
  playerIds: string[];
  /** `venues.venue_id`, or several joined by commas (a club and its sites). Set from /courts links. */
  venue: string | null;
};

export const EMPTY_FILTER: MatchFilter = { event: null, type: null, playerIds: [], venue: null };

// ─── Ordering ────────────────────────────────────────────────────────────────

function compareDesc(a: string | number | null, b: string | number | null): number {
  if (a === b) return 0;
  if (a === null) return 1; // nulls last
  if (b === null) return -1;
  return a < b ? 1 : -1;
}

/** Newest first: date, time, event, id (all desc, nulls last). */
export function compareMatchesDesc(a: IndexedMatch, b: IndexedMatch): number {
  return (
    compareDesc(a.date_local, b.date_local) ||
    compareDesc(a.time_local, b.time_local) ||
    compareDesc(a.event_id, b.event_id) ||
    compareDesc(a.match_id, b.match_id)
  );
}

// ─── Players ─────────────────────────────────────────────────────────────────

export function buildPlayerMatchIndex(rows: TeamEntry[]): PlayerMatchIndex {
  const index: PlayerMatchIndex = new Map();
  for (const row of rows) {
    for (const pid of [row.player_1_id, row.player_2_id]) {
      if (pid === null || pid === undefined) continue;
      const key = String(pid);
      let matches = index.get(key);
      if (!matches) {
        matches = new Map();
        index.set(key, matches);
      }
      matches.set(Number(row.match_id), row.team_number);
    }
  }
  return index;
}

// ─── Filtering ───────────────────────────────────────────────────────────────

/**
 * Applies event, type, venue and players (every selected player must have played).
 * Player filtering needs `playerIndex`; without it the player filter is
 * ignored (the caller shows a loading state meanwhile). Output is ordered
 * newest first.
 */
export function filterIndex(
  matches: IndexedMatch[],
  filter: MatchFilter,
  playerIndex: PlayerMatchIndex | null,
): IndexedMatch[] {
  const venues = filter.venue !== null ? new Set(filter.venue.split(",")) : null;
  const playerSets =
    filter.playerIds.length > 0 && playerIndex
      ? filter.playerIds.map((id) => playerIndex.get(id) ?? new Map())
      : null;

  return matches
    .filter((m) => {
      if (filter.event !== null && m.event_id !== filter.event) return false;
      if (filter.type !== null && m.type !== filter.type) return false;
      if (venues && !(m.venue_id && venues.has(m.venue_id))) return false;
      if (playerSets && !playerSets.every((s) => s.has(m.match_id))) return false;
      return true;
    })
    .sort(compareMatchesDesc);
}

// ─── Grouping and counts ─────────────────────────────────────────────────────

export type DayGroup<T> = { date: string | null; matches: T[] };

/** Groups consecutive matches (already ordered) by `date_local`. */
export function groupByDay<T extends { date_local: string | null }>(
  matches: T[],
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const match of matches) {
    const last = groups[groups.length - 1];
    if (last && last.date === match.date_local) last.matches.push(match);
    else groups.push({ date: match.date_local, matches: [match] });
  }
  return groups;
}

export const monthKey = (date: string) => date.slice(0, 7);

/** "YYYY-MM" → number of matches. */
export function monthCounts(matches: IndexedMatch[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const m of matches) {
    if (!m.date_local) continue;
    const key = monthKey(m.date_local);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Every "YYYY-MM" from `from` to `to`, inclusive. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  if (!y || !m || !ty || !tm) return out;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export type DayCount = { count: number; scheduled: number };

/** "YYYY-MM-DD" → counts, for one month ("YYYY-MM"). */
export function dayCounts(matches: IndexedMatch[], month: string): Map<string, DayCount> {
  const counts = new Map<string, DayCount>();
  for (const m of matches) {
    if (!m.date_local || monthKey(m.date_local) !== month) continue;
    const entry = counts.get(m.date_local) ?? { count: 0, scheduled: 0 };
    entry.count += 1;
    if (m.status === "scheduled") entry.scheduled += 1;
    counts.set(m.date_local, entry);
  }
  return counts;
}

/** Scheduled matches today or later, soonest first. */
export function upcoming(matches: IndexedMatch[], today: string): IndexedMatch[] {
  return matches
    .filter((m) => m.status === "scheduled" && m.date_local !== null && m.date_local >= today)
    .sort((a, b) => -compareMatchesDesc(a, b));
}

// ─── Head to head ────────────────────────────────────────────────────────────

export type HeadToHead = {
  /** Opposite sides: wins for a, wins for b. */
  aWins: number;
  bWins: number;
  /** Same side: wins and losses together. */
  togetherWins: number;
  togetherLosses: number;
};

/** Record between two players over `matches` (only decided ones count). */
export function headToHead(
  matches: IndexedMatch[],
  playerIndex: PlayerMatchIndex,
  a: string,
  b: string,
): HeadToHead {
  const result: HeadToHead = { aWins: 0, bWins: 0, togetherWins: 0, togetherLosses: 0 };
  const aTeams = playerIndex.get(a);
  const bTeams = playerIndex.get(b);
  if (!aTeams || !bTeams) return result;

  for (const m of matches) {
    if (m.status !== "completed" && m.status !== "forfeit") continue;
    if (m.winner_team === null) continue;
    const aTeam = aTeams.get(m.match_id);
    const bTeam = bTeams.get(m.match_id);
    if (aTeam === undefined || bTeam === undefined || aTeam === null || bTeam === null) continue;
    if (aTeam === bTeam) {
      if (m.winner_team === aTeam) result.togetherWins += 1;
      else result.togetherLosses += 1;
    } else if (m.winner_team === aTeam) result.aWins += 1;
    else if (m.winner_team === bTeam) result.bWins += 1;
  }
  return result;
}

// ─── Dates ───────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");

export function ymd(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseYmd(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}
