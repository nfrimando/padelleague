// Suggested raters for a recalibration: the members who played most with or against the
// player lately know their level best. Pure; the admin suggestions route feeds it.

import type { TeamEntry } from "@/lib/matchIndex";

export type SuggestedRater = {
  player_id: number;
  /** Matches as partners. */
  with: number;
  /** Matches as opponents. */
  against: number;
  /** `date_local` of the latest shared match, or null when undated. */
  last_played: string | null;
};

export const SUGGEST_WINDOW_DAYS = 180;
export const SUGGEST_LIMIT = 8;
/** Below this many candidates in the window, fall back to every shared match. */
const MIN_IN_WINDOW = 5;

function toId(value: string | number | null): number | null {
  if (value === null) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function tally(
  subjectId: number,
  teams: TeamEntry[],
  dates: Map<number, string | null>,
  since: string | null,
): Map<number, SuggestedRater> {
  const byMatch = new Map<number, TeamEntry[]>();
  for (const t of teams) {
    const list = byMatch.get(t.match_id) ?? [];
    list.push(t);
    byMatch.set(t.match_id, list);
  }

  const out = new Map<number, SuggestedRater>();
  for (const [matchId, rows] of byMatch) {
    const date = dates.get(matchId) ?? null;
    if (since !== null && (date === null || date < since)) continue;
    const mine = rows.find((r) => toId(r.player_1_id) === subjectId || toId(r.player_2_id) === subjectId);
    if (!mine) continue;
    for (const row of rows) {
      const together = row === mine;
      for (const raw of [row.player_1_id, row.player_2_id]) {
        const id = toId(raw);
        if (id === null || id === subjectId) continue;
        const entry = out.get(id) ?? { player_id: id, with: 0, against: 0, last_played: null };
        if (together) entry.with += 1;
        else entry.against += 1;
        if (date !== null && (entry.last_played === null || date > entry.last_played)) entry.last_played = date;
        out.set(id, entry);
      }
    }
  }
  return out;
}

/**
 * Rank the players who shared matches with `subjectId` (partners and opponents): most shared
 * matches in the last SUGGEST_WINDOW_DAYS first, then the most recent. When fewer than 5 qualify
 * in the window, every shared match counts. `exclude` holds current raters.
 */
export function rankSuggestedRaters(
  subjectId: number,
  teams: TeamEntry[],
  dates: Map<number, string | null>,
  opts: { exclude?: Iterable<number>; today?: Date; limit?: number } = {},
): SuggestedRater[] {
  const exclude = new Set(opts.exclude ?? []);
  const today = opts.today ?? new Date();
  const since = new Date(today.getTime() - SUGGEST_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);

  const pick = (map: Map<number, SuggestedRater>) => [...map.values()].filter((r) => !exclude.has(r.player_id));
  let list = pick(tally(subjectId, teams, dates, since));
  if (list.length < MIN_IN_WINDOW) list = pick(tally(subjectId, teams, dates, null));

  return list
    .sort(
      (a, b) =>
        b.with + b.against - (a.with + a.against) ||
        (b.last_played ?? "").localeCompare(a.last_played ?? "") ||
        a.player_id - b.player_id,
    )
    .slice(0, opts.limit ?? SUGGEST_LIMIT);
}
