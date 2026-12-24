import { computeV3ExpectedWinProbability } from "@/lib/ratings/v3/calculate";
import { calculateRatings } from "@/lib/ratingCalculator";

// Keep in step with MATCH_TYPES in src/app/api/admin/matches/_lib/matchInput.ts.
export const MATCH_TYPES = [
  { value: "duel", label: "Duel" },
  { value: "group", label: "Group" },
  { value: "semis", label: "Semis" },
  { value: "finals", label: "Finals" },
  { value: "kotc", label: "KOTC" },
] as const;

export function matchTypeLabel(type: string | null | undefined): string {
  return MATCH_TYPES.find((t) => t.value === type)?.label ?? type ?? "Match";
}

// ─── Set scores ──────────────────────────────────────────────────────────────

/** One set as typed: raw strings so an empty box stays empty. */
export type SetDraft = { a: string; b: string };
export const EMPTY_SETS: SetDraft[] = [
  { a: "", b: "" },
  { a: "", b: "" },
  { a: "", b: "" },
];

export type SetScore = { team1Games: number; team2Games: number };

export type ParsedScore = {
  /** Complete, valid sets in order (only those that count). */
  sets: SetScore[];
  /** 1 or 2 once the sets decide the match. */
  winner: 1 | 2 | null;
  /** The first two sets are split 1–1, so a deciding set is needed. */
  needsThirdSet: boolean;
  /** Blocking problem (tied set, half-filled set, no winner yet). */
  error: string | null;
  /** Non-blocking: a score that isn't a normal padel set (e.g. 10-8 super tiebreak). */
  warning: string | null;
};

function toGames(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  return Number(trimmed);
}

/** A normal set: 6–0…6–4, 7–5 or 7–6. */
export function isStandardSet(x: number, y: number): boolean {
  const hi = Math.max(x, y);
  const lo = Math.min(x, y);
  return (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6));
}

/**
 * Reads the set grid. The third set only counts when the first two are split; once two sets go
 * the same way the match is decided and a third set is ignored.
 */
export function parseScore(drafts: SetDraft[]): ParsedScore {
  const sets: SetScore[] = [];
  let warning: string | null = null;
  let t1 = 0;
  let t2 = 0;

  for (let i = 0; i < 3; i++) {
    const draft = drafts[i] ?? { a: "", b: "" };
    const decided = t1 === 2 || t2 === 2;
    if (decided) break;
    if (i === 2 && !(t1 === 1 && t2 === 1)) break;

    const a = draft.a.trim();
    const b = draft.b.trim();
    if (!a && !b) {
      return result(sets, t1, t2, null, warning);
    }
    const x = toGames(a);
    const y = toGames(b);
    if (x === null || y === null) {
      return { ...result(sets, t1, t2, null, warning), error: `Set ${i + 1}: enter both scores.` };
    }
    if (x === y) {
      return { ...result(sets, t1, t2, null, warning), error: `Set ${i + 1} can't be tied.` };
    }
    if (!isStandardSet(x, y) && !warning) {
      warning = `Set ${i + 1} (${x}–${y}) isn't a usual set score. Double-check it.`;
    }
    sets.push({ team1Games: x, team2Games: y });
    if (x > y) t1 += 1;
    else t2 += 1;
  }

  return result(sets, t1, t2, null, warning);
}

function result(
  sets: SetScore[],
  t1: number,
  t2: number,
  error: string | null,
  warning: string | null,
): ParsedScore {
  const winner = t1 === 2 ? 1 : t2 === 2 ? 2 : null;
  return {
    sets,
    winner,
    needsThirdSet: t1 === 1 && t2 === 1,
    error,
    warning,
  };
}

/** What still blocks saving a result, or null when it's ready. */
export function scoreBlocker(score: ParsedScore): string | null {
  if (score.error) return score.error;
  if (score.sets.length === 0) return "Enter the set scores.";
  if (!score.winner) return score.needsThirdSet ? "Enter the deciding set." : "Enter the second set.";
  return null;
}

// ─── Ratings ─────────────────────────────────────────────────────────────────

export type Lineup = [team1: [string, string], team2: [string, string]];

/** Team A's chance to win from current ratings, or null if any rating is missing. */
export function winProbability(
  lineup: Lineup,
  ratingOf: (playerId: string) => number | null,
): number | null {
  const r = lineup.flat().map(ratingOf);
  if (r.some((v) => v === null)) return null;
  const [p1] = computeV3ExpectedWinProbability(
    ((r[0] as number) + (r[1] as number)) / 2,
    ((r[2] as number) + (r[3] as number)) / 2,
  );
  return p1;
}

export type RatingPreviewRow = { playerId: string; team: 1 | 2; pre: number; post: number; delta: number };

/** Each player's rating change for these sets (v3, the same calculation the server runs). */
export function previewRatings(
  lineup: Lineup,
  sets: SetScore[],
  ratingOf: (playerId: string) => number | null,
): RatingPreviewRow[] | null {
  if (sets.length === 0) return null;
  const ids = lineup.flat();
  const pre = ids.map(ratingOf);
  if (pre.some((v) => v === null)) return null;
  const calc = calculateRatings<string>(
    {
      sets,
      team1: {
        player1: { playerId: ids[0], preMatchRating: pre[0] as number },
        player2: { playerId: ids[1], preMatchRating: pre[1] as number },
      },
      team2: {
        player1: { playerId: ids[2], preMatchRating: pre[2] as number },
        player2: { playerId: ids[3], preMatchRating: pre[3] as number },
      },
    },
    "v3",
  );
  return calc.ratings.map((r) => ({
    playerId: r.playerId,
    team: r.team,
    pre: r.ratingPre,
    post: r.ratingPost,
    delta: r.ratingDelta,
  }));
}

// ─── Remembered defaults ─────────────────────────────────────────────────────

const LAST_USED_KEY = "admin.match.lastUsed";

export type MatchDefaults = { eventId: string; type: string; venue: string };

export function readLastUsed(): Partial<MatchDefaults> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(LAST_USED_KEY) ?? "{}") as Partial<MatchDefaults>;
  } catch {
    return {};
  }
}

export function rememberLastUsed(values: MatchDefaults) {
  try {
    window.localStorage.setItem(LAST_USED_KEY, JSON.stringify(values));
  } catch {
    // private mode etc.: defaults just won't stick
  }
}

/**
 * Defaults for a new match: the live event if there is exactly one, else the last one used (if it
 * still exists); the last type (else duel); the last venue.
 */
export function newMatchDefaults(
  lastUsed: Partial<MatchDefaults>,
  liveEventIds: string[],
  knownEventIds: Set<string>,
): MatchDefaults {
  const eventId =
    liveEventIds.length === 1
      ? liveEventIds[0]
      : lastUsed.eventId && knownEventIds.has(lastUsed.eventId)
        ? lastUsed.eventId
        : "";
  const type = MATCH_TYPES.some((t) => t.value === lastUsed.type) ? (lastUsed.type as string) : "duel";
  return { eventId, type, venue: lastUsed.venue ?? "" };
}

/** Today in Manila as YYYY-MM-DD (the league's local date). */
export function todayLocal(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);
}
