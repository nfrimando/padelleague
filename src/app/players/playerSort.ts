import type { PlayerCardStats } from "@/lib/usePlayerCards";

export type PlayerSortKey =
  | "active"
  | "rating"
  | "hot"
  | "winrate"
  | "matches"
  | "streak"
  | "new";

/**
 * On fire is the default: it is always current (only players with a rating
 * change in the last 30 days have a value) and not biased to the top rated.
 */
export const DEFAULT_SORT: PlayerSortKey = "hot";

/** Players need this many matches before their win % counts for the Win % sort. */
export const WINRATE_MIN_MATCHES = 10;

export const SORT_OPTIONS: Array<{ key: PlayerSortKey; label: string; hint: string }> = [
  { key: "hot", label: "On fire", hint: "Biggest rating gain, last 30 days" },
  { key: "active", label: "Recently active", hint: "Latest match first" },
  { key: "rating", label: "Top rated", hint: "Highest current rating" },
  { key: "winrate", label: "Win %", hint: `Best win rate, ${WINRATE_MIN_MATCHES}+ matches` },
  { key: "matches", label: "Most matches", hint: "Most completed matches" },
  { key: "streak", label: "Hot streak", hint: "Longest current win streak" },
  { key: "new", label: "New faces", hint: "Most recent debuts" },
];

export function parseSortKey(value: string | null | undefined): PlayerSortKey {
  return SORT_OPTIONS.some((o) => o.key === value) ? (value as PlayerSortKey) : DEFAULT_SORT;
}

export function sortLabel(key: PlayerSortKey): string {
  return SORT_OPTIONS.find((o) => o.key === key)?.label ?? "";
}

function winRate(s: PlayerCardStats | undefined): number | null {
  if (!s || s.matchesCompleted < WINRATE_MIN_MATCHES) return null;
  const decided = s.wins + s.losses;
  return decided > 0 ? s.wins / decided : null;
}

/**
 * The value each sort orders by, larger first. `null` means "no value": those
 * players go last. Dates are ISO strings, compared as text.
 */
export function sortValue(key: PlayerSortKey, s: PlayerCardStats | undefined): number | string | null {
  switch (key) {
    case "active":
      return s?.lastMatchDate ?? null;
    case "rating":
      return s?.latestRating ?? null;
    case "hot":
      return s?.rating30dDelta ?? null;
    case "winrate":
      return winRate(s);
    case "matches":
      return s && s.matchesCompleted > 0 ? s.matchesCompleted : null;
    case "streak":
      return s && s.matchesCompleted > 0 ? s.streak : null;
    case "new":
      return s?.firstMatchDate ?? null;
  }
}

function compareDesc(a: number | string | null, b: number | string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return b - a;
  return String(b).localeCompare(String(a));
}

/**
 * Tie-break before rating. On fire leaves most players without a value, so
 * those follow in recency order (it doubles as the quiet-month fallback).
 */
function tieBreakValue(key: PlayerSortKey, s: PlayerCardStats | undefined): string | null {
  return key === "hot" ? (s?.lastMatchDate ?? null) : null;
}

/**
 * Sorts players by `key`; ties break by recency (On fire only), then rating,
 * then name. Returns a new array.
 */
export function sortPlayers<P extends { player_id: string | number; name: string }>(
  players: P[],
  cards: Map<string, PlayerCardStats>,
  key: PlayerSortKey,
): P[] {
  return [...players].sort((a, b) => {
    const sa = cards.get(String(a.player_id));
    const sb = cards.get(String(b.player_id));
    return (
      compareDesc(sortValue(key, sa), sortValue(key, sb)) ||
      compareDesc(tieBreakValue(key, sa), tieBreakValue(key, sb)) ||
      compareDesc(sa?.latestRating ?? null, sb?.latestRating ?? null) ||
      a.name.localeCompare(b.name)
    );
  });
}
