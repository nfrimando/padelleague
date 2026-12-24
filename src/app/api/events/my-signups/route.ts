import type { EventSignupStatus } from "@/lib/eventSignupStatus";
import { NextResponse } from "next/server";
import {
  getServerServiceClient,
  getServerUserClient,
} from "@/app/api/_lib/supabase";

const EMPTY = { statusByEvent: {}, pendingInviteEventIds: [] };

/** GET /api/events/my-signups — the caller's live signup status per event, plus
 *  events with a partner invite awaiting the caller's reply */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return NextResponse.json(EMPTY);
  }

  let userClient;
  try {
    userClient = getServerUserClient(authorization);
  } catch {
    return NextResponse.json(EMPTY);
  }

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user?.email) {
    return NextResponse.json(EMPTY);
  }

  let serviceClient;
  try {
    serviceClient = getServerServiceClient();
  } catch {
    return NextResponse.json(EMPTY);
  }

  const { data: player } = await serviceClient
    .from("players")
    .select("player_id")
    .eq("email", user.email)
    .maybeSingle();

  if (!player) {
    return NextResponse.json(EMPTY);
  }

  const [{ data: signups }, { data: invites }] = await Promise.all([
    serviceClient
      .from("signups_events")
      .select("event_id, status, created_at")
      .eq("player_id", player.player_id)
      .neq("status", "cancelled")
      .order("created_at", { ascending: true }),
    serviceClient
      .from("event_signup_pairs")
      .select("event_id")
      .eq("invitee_player_id", player.player_id)
      .eq("status", "pending"),
  ]);

  // Latest live signup per event wins.
  const statusByEvent: Record<number, EventSignupStatus> = {};
  for (const s of signups ?? []) {
    statusByEvent[Number(s.event_id)] = s.status as EventSignupStatus;
  }
  const pendingInviteEventIds = [
    ...new Set((invites ?? []).map((i) => Number(i.event_id))),
  ];

  return NextResponse.json({ statusByEvent, pendingInviteEventIds });
}
