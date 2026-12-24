import type { EventSignupStatus, MySignupDetail } from "@/lib/eventSignupStatus";
import { NextResponse } from "next/server";
import {
  getServerServiceClient,
  getServerUserClient,
} from "@/app/api/_lib/supabase";
import { selectPlayerForUser } from "@/app/api/_lib/currentPlayer";

const EMPTY = { statusByEvent: {}, pendingInviteEventIds: [], signups: [] };

/** GET /api/events/my-signups — the caller's live signup status per event, plus
 *  events with a partner invite awaiting the caller's reply. `?detail=1` adds
 *  `signups`: each live signup to a published event with its event and paid flag. */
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

  const { data: player } = await selectPlayerForUser(serviceClient, user, "player_id");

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

  const detail = new URL(request.url).searchParams.get("detail") === "1";
  if (!detail) return NextResponse.json({ statusByEvent, pendingInviteEventIds });

  const details = await loadSignupDetails(serviceClient, player.player_id);
  return NextResponse.json({ statusByEvent, pendingInviteEventIds, signups: details });
}

type ServiceClient = ReturnType<typeof getServerServiceClient>;

async function loadSignupDetails(client: ServiceClient, playerId: number): Promise<MySignupDetail[]> {
  const { data: rows } = await client
    .from("signups_events")
    .select(
      "id, event_id, status, looking_for_partner, created_at, event:events(name, start_date, end_date, status, signup_mode, requires_payment, registration_fee, payment_instructions, visibility, deleted_at)",
    )
    .eq("player_id", playerId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });

  type Row = {
    id: string;
    event_id: number;
    status: string;
    looking_for_partner: boolean | null;
    event: (MySignupDetail["event"] & { visibility: string | null; deleted_at: string | null }) | null;
  };
  // Latest live signup per published event.
  const seen = new Set<number>();
  const live = ((rows ?? []) as unknown as Row[]).filter((r) => {
    if (!r.event || r.event.visibility !== "published" || r.event.deleted_at) return false;
    if (seen.has(Number(r.event_id))) return false;
    seen.add(Number(r.event_id));
    return true;
  });

  const payable = live.filter((r) => r.event?.requires_payment).map((r) => r.id);
  const paidIds = new Set<string>();
  if (payable.length > 0) {
    const { data: paid } = await client
      .from("payments")
      .select("signup_id")
      .in("signup_id", payable)
      .eq("status", "paid");
    for (const p of paid ?? []) paidIds.add(String(p.signup_id));
  }

  return live.map((r) => ({
    id: r.id,
    event_id: Number(r.event_id),
    status: r.status as EventSignupStatus,
    looking_for_partner: Boolean(r.looking_for_partner),
    paid: paidIds.has(r.id),
    event: {
      name: r.event?.name ?? null,
      start_date: r.event?.start_date ?? null,
      end_date: r.event?.end_date ?? null,
      status: r.event?.status ?? null,
      signup_mode: r.event?.signup_mode ?? null,
      requires_payment: Boolean(r.event?.requires_payment),
      registration_fee: r.event?.registration_fee ?? null,
      payment_instructions: r.event?.payment_instructions ?? null,
    },
  }));
}
