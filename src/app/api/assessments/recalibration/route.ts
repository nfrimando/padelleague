import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { getRecalibrationCooldownStatus } from "@/app/api/assessments/_lib/cooldown";
import { fetchLatestRatingsByPlayerIds } from "@/lib/ratingLedger";
import { notifyRecalibrationRequested } from "@/lib/email/notifications/recalibrationRequested";

/** GET /api/assessments/recalibration — the signed-in player's cooldown status. */
export async function GET(request: Request) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getRecalibrationCooldownStatus(getServerServiceClient(), auth.playerId));
}

/**
 * POST /api/assessments/recalibration — a player asks for their own rating to be re-assessed.
 * Body: { requestor_notes? }. Snapshots the current ledger rating and emails the admins.
 */
export async function POST(request: Request) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  let body: { requestor_notes?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const requestorNotes =
    typeof body.requestor_notes === "string" && body.requestor_notes.trim()
      ? body.requestor_notes.trim().slice(0, 2000)
      : null;

  const client = getServerServiceClient();

  const cooldown = await getRecalibrationCooldownStatus(client, auth.playerId);
  if (!cooldown.eligible) {
    return NextResponse.json(
      {
        error: cooldown.hasOpenRequest
          ? "You already have a recalibration request open."
          : "You can only request a recalibration every 3 months.",
        nextEligibleAt: cooldown.nextEligibleAt,
      },
      { status: 409 },
    );
  }

  const ratingAtRequest = (await fetchLatestRatingsByPlayerIds(client, [auth.playerId])).get(String(auth.playerId));
  if (ratingAtRequest == null) {
    return NextResponse.json({ error: "Could not resolve your current rating." }, { status: 409 });
  }

  const { data: inserted, error } = await client
    .from("assessments")
    .insert({
      kind: "recalibration",
      player_id: auth.playerId,
      rating_at_request: ratingAtRequest,
      requestor_notes: requestorNotes,
    })
    .select("id, status, requested_at")
    .single();

  if (error || !inserted) {
    return NextResponse.json({ error: error?.message ?? "Failed to submit request." }, { status: 500 });
  }

  const { data: player } = await client
    .from("players")
    .select("name, nickname")
    .eq("player_id", auth.playerId)
    .maybeSingle();

  await notifyRecalibrationRequested({
    assessmentId: inserted.id as number,
    playerName: (player?.name as string | null) ?? null,
    playerNickname: (player?.nickname as string | null) ?? null,
    currentRating: ratingAtRequest,
  }).catch((err) => console.error("[email] notifyRecalibrationRequested failed:", err));

  return NextResponse.json({ request: inserted }, { status: 201 });
}
