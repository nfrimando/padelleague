import type { AdminSupabaseClient } from "@/app/api/admin/_lib/auth";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { reanchorPlayerChainsAfter } from "@/lib/ratings/reanchorChain";
import type { SetScoreInput } from "./matchInput";

/** A member-posted score awaiting confirmation (`match_reports`). Open = pending or disputed. */
export type MatchReport = {
  id: number;
  match_id: number;
  sets: SetScoreInput[];
  reported_by_player_id: number | null;
  reported_team: 1 | 2;
  status: "pending" | "confirmed" | "disputed" | "withdrawn";
  dispute_note: string | null;
  created_at: string;
};

export const OPEN_REPORT_STATUSES = ["pending", "disputed"] as const;

const REPORT_COLUMNS =
  "id,match_id,sets,reported_by_player_id,reported_team,status,dispute_note,created_at";

export type Reviewer = { playerId?: number | null; adminUserId?: string | null };

/** The match's open report, if any. Reads with the service client (reporter ids are server-only). */
export async function loadOpenReport(matchId: number): Promise<MatchReport | null> {
  const { data } = await getServerServiceClient()
    .from("match_reports")
    .select(REPORT_COLUMNS)
    .eq("match_id", matchId)
    .in("status", [...OPEN_REPORT_STATUSES])
    .maybeSingle();
  return (data as MatchReport | null) ?? null;
}

/** Open reports of many matches, keyed by match id. */
export async function loadOpenReports(matchIds: number[]): Promise<Map<number, MatchReport>> {
  if (matchIds.length === 0) return new Map();
  const { data } = await getServerServiceClient()
    .from("match_reports")
    .select(REPORT_COLUMNS)
    .in("match_id", matchIds)
    .in("status", [...OPEN_REPORT_STATUSES]);
  return new Map(((data ?? []) as MatchReport[]).map((r) => [r.match_id, r]));
}

/**
 * Closes the match's open report: `confirmed` once a result is recorded, `withdrawn` when it is
 * replaced, rejected or the match no longer needs it. Non-fatal: logs and carries on.
 */
export async function closeOpenReport(
  matchId: number,
  status: "confirmed" | "withdrawn",
  reviewer: Reviewer = {},
): Promise<void> {
  const { error } = await getServerServiceClient()
    .from("match_reports")
    .update({
      status,
      reviewed_by_player_id: reviewer.playerId ?? null,
      reviewed_by_admin: reviewer.adminUserId ?? null,
      reviewed_at: new Date().toISOString(),
    })
    .eq("match_id", matchId)
    .in("status", [...OPEN_REPORT_STATUSES]);
  if (error) console.error(`[match_reports] Failed to close report for match ${matchId}:`, error);
}

/**
 * Undoes a recorded result (completed or forfeit): removes its sets, every rating row (the ledger
 * trigger drops the events), sets won, winner and predictions, then re-anchors the four players'
 * later rating chains. The caller sets the new status.
 */
export async function clearMatchResult(
  supabase: AdminSupabaseClient,
  matchId: number,
  playerIds: number[],
): Promise<{ ok: true; warnings: string[] } | { ok: false; error: string }> {
  const { data: anchorRow } = await supabase
    .from("matches")
    .select("result_recorded_at")
    .eq("match_id", matchId)
    .maybeSingle();
  const pivotAt = (anchorRow?.result_recorded_at as string | null) ?? null;

  const steps: Array<[string, PromiseLike<{ error: { message: string } | null }>]> = [
    ["ratings", supabase.from("match_player_ratings").delete().eq("match_id", matchId)],
    ["predictions", supabase.from("predictions").delete().eq("match_id", matchId)],
    ["sets", supabase.from("match_sets").delete().eq("match_id", matchId)],
    ["sets won", supabase.from("match_teams").update({ sets_won: null }).eq("match_id", matchId)],
    ["winner", supabase.from("matches").update({ winner_team: null }).eq("match_id", matchId)],
  ];
  for (const [label, step] of steps) {
    const { error } = await step;
    if (error) return { ok: false, error: `Failed to clear the result (${label}): ${error.message}` };
  }

  let warnings: string[] = [];
  try {
    const report = await reanchorPlayerChainsAfter(supabase, { pivotAt, playerIds });
    warnings = report.warnings;
  } catch (err) {
    console.error("[ratings] Failed to re-anchor chains after undoing a result:", err);
    warnings = ["Result removed, but failed to re-anchor the players' rating chains."];
  }
  return { ok: true, warnings };
}
