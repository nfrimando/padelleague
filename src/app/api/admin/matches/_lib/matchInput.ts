import { isRecord } from "@/app/api/admin/_lib/auth";

// Every match type in prod. `semis` was missing from the old validators, so saving a semis match's
// details failed; keep this list in step with `MATCH_TYPES` in src/components/admin/matches/matchForm.ts.
export const MATCH_TYPES = ["duel", "group", "semis", "finals", "kotc"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

export function isMatchType(value: unknown): value is MatchType {
  return typeof value === "string" && (MATCH_TYPES as readonly string[]).includes(value);
}

export type SetScoreInput = {
  team1Games: number;
  team2Games: number;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseSetScore(value: unknown, index: number, errors: string[]): SetScoreInput | null {
  if (!isRecord(value)) {
    errors.push(`sets[${index}] must be an object.`);
    return null;
  }
  if (!isFiniteNumber(value.team1Games) || !isFiniteNumber(value.team2Games)) {
    errors.push(`sets[${index}] must include numeric team1Games and team2Games.`);
    return null;
  }
  if (value.team1Games < 0 || value.team2Games < 0) {
    errors.push(`sets[${index}] game scores cannot be negative.`);
    return null;
  }
  if (value.team1Games === value.team2Games) {
    errors.push(`sets[${index}] cannot be tied.`);
    return null;
  }
  return { team1Games: value.team1Games, team2Games: value.team2Games };
}

/**
 * Parses an optional `sets` payload. Returns undefined when absent; pushes to `errors` when it is
 * present but malformed, empty, or has no clear winner.
 */
export function parseSets(value: unknown, errors: string[]): SetScoreInput[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    errors.push("sets must be an array when provided.");
    return undefined;
  }
  const sets: SetScoreInput[] = [];
  value.forEach((set, index) => {
    const parsed = parseSetScore(set, index, errors);
    if (parsed) sets.push(parsed);
  });
  if (sets.length === 0) {
    errors.push("At least one set is required.");
    return undefined;
  }
  return sets;
}

export function winnerOfSets(sets: SetScoreInput[]): 1 | 2 | null {
  let team1 = 0;
  let team2 = 0;
  for (const set of sets) {
    if (set.team1Games > set.team2Games) team1 += 1;
    else team2 += 1;
  }
  return team1 > team2 ? 1 : team2 > team1 ? 2 : null;
}
