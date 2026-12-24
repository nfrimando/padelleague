import type { SupabaseClient } from "@supabase/supabase-js";

export const RECALIBRATION_COOLDOWN_DAYS = 90;

export type RecalibrationCooldownStatus = {
  eligible: boolean;
  nextEligibleAt: string | null;
  lastRequestedAt: string | null;
  hasOpenRequest: boolean;
};

// The cooldown is based on the player's most recent non-cancelled recalibration — a
// cancelled one (e.g. due to suspected influence) never blocks a new one.
export async function getRecalibrationCooldownStatus(
  serviceClient: SupabaseClient,
  playerId: number,
): Promise<RecalibrationCooldownStatus> {
  const { data } = await serviceClient
    .from("assessments")
    .select("requested_at, status")
    .eq("kind", "recalibration")
    .eq("player_id", playerId)
    .neq("status", "cancelled")
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) {
    return { eligible: true, nextEligibleAt: null, lastRequestedAt: null, hasOpenRequest: false };
  }

  const lastRequestedAt = data.requested_at as string;
  const next = new Date(new Date(lastRequestedAt).getTime() + RECALIBRATION_COOLDOWN_DAYS * 86_400_000);
  const hasOpenRequest = data.status === "pending";

  return {
    eligible: !hasOpenRequest && Date.now() >= next.getTime(),
    nextEligibleAt: next.toISOString(),
    lastRequestedAt,
    hasOpenRequest,
  };
}
