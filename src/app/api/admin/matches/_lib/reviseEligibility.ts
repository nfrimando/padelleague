import type { AdminSupabaseClient } from "@/app/api/admin/_lib/auth";

// Mirrors toPriority from resolvePreMatchRatings.ts — keep in sync if formula priorities change
function toPriority(formulaName: unknown): number {
  const formula = String(formulaName || "").toLowerCase();
  return formula === "v3" ? 2 : formula === "v2" ? 1 : 0;
}

function compareNullableStringDesc(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b.localeCompare(a);
}

type MatchMeta = {
  priority: number;
  recordedAt: string | null;
  dateLocal: string | null;
  timeLocal: string | null;
};

type MatchRelationRow = {
  date_local?: string | null;
  time_local?: string | null;
  result_recorded_at?: string | null;
};

export type ReviseEligibility =
  | { ok: true }
  | { ok: false; status: number; error: string; blockingMatchId?: number | null };

/**
 * A completed match's score can be revised only while it is the latest rated match for all of its
 * players. "Latest" means latest in the ledger, so it orders by matches.result_recorded_at — the
 * same anchor player_rating_events.occurred_at is stamped from (see 20260904000000) — and only
 * falls back to play date/time/id for a match that has no anchor yet.
 */
export async function checkReviseEligibility(
  supabase: AdminSupabaseClient,
  matchId: number,
  playerIds: number[],
): Promise<ReviseEligibility> {
  const { data: allRatings, error } = await supabase
    .from("match_player_ratings")
    .select("player_id, match_id, formula_name, matches(date_local, time_local, result_recorded_at)")
    .in("player_id", playerIds);
  if (error) {
    return { ok: false, status: 500, error: error.message || "Failed to load player ratings." };
  }

  const byPlayer = new Map<number, Map<number, MatchMeta>>();
  for (const row of (allRatings ?? []) as Array<{
    player_id: number | null;
    match_id: number | null;
    formula_name: string | null;
    matches: MatchRelationRow | MatchRelationRow[] | null;
  }>) {
    if (typeof row.player_id !== "number" || typeof row.match_id !== "number") continue;
    const m = Array.isArray(row.matches) ? row.matches[0] : row.matches;
    const priority = toPriority(row.formula_name);
    const perMatch = byPlayer.get(row.player_id) ?? new Map<number, MatchMeta>();
    const existing = perMatch.get(row.match_id);
    if (!existing || priority >= existing.priority) {
      perMatch.set(row.match_id, {
        priority,
        recordedAt: m?.result_recorded_at ?? null,
        dateLocal: m?.date_local ?? null,
        timeLocal: m?.time_local ?? null,
      });
    }
    byPlayer.set(row.player_id, perMatch);
  }

  const latestMatchId = (perMatch: Map<number, MatchMeta>): number | null => {
    const sorted = Array.from(perMatch.entries()).sort(([aId, a], [bId, b]) => {
      return (
        compareNullableStringDesc(a.recordedAt, b.recordedAt) ||
        compareNullableStringDesc(a.dateLocal, b.dateLocal) ||
        compareNullableStringDesc(a.timeLocal, b.timeLocal) ||
        bId - aId
      );
    });
    return sorted.length > 0 ? sorted[0][0] : null;
  };

  for (const playerId of playerIds) {
    const perMatch = byPlayer.get(playerId);
    if (!perMatch) {
      return {
        ok: false,
        status: 409,
        error: `Player ${playerId} has no rating history. Cannot revise this match.`,
      };
    }
    const latest = latestMatchId(perMatch);
    if (latest !== matchId) {
      return {
        ok: false,
        status: 409,
        blockingMatchId: latest,
        error: `A player has played a later match (#${latest ?? "?"}). A score can only be edited while it is the latest match for all four players.`,
      };
    }
  }
  return { ok: true };
}
