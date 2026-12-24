import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { resolveCallerPlayerId, isAdminUser } from "@/app/api/events/_lib/auth";
import { fetchLatestRatingsByPlayerIds } from "@/lib/ratingLedger";
import { callerIsMember, maskPlayerForViewer } from "@/app/api/_lib/viewerPrivacy";
import { loadPlayers, type PairRow, type PartnerPlayer } from "@/app/api/events/_lib/pairs";
import type { EventSignupStatus } from "@/lib/eventSignupStatus";
import type { PairPartnerView } from "@/lib/types";

type SignupPlayerRow = {
  id: string;
  player_id: number | null;
  status: EventSignupStatus;
  pair_id: string | null;
  looking_for_partner: boolean | null;
  player: {
    player_id: number;
    name: string | null;
    nickname: string | null;
    image_link: string | null;
  } | null;
};

/** Flatten a pair from one member's point of view. */
function toPartnerView(
  pair: PairRow,
  playerId: number,
  people: Map<number, PartnerPlayer>,
): PairPartnerView {
  const isInitiator = pair.initiator_player_id === playerId;
  const partnerId = isInitiator ? pair.invitee_player_id : pair.initiator_player_id;
  return {
    pair_id: pair.id,
    status: pair.status,
    role: isInitiator ? "initiator" : "invitee",
    partner: people.get(partnerId) ?? null,
  };
}

/**
 * GET /api/events/[id]/signups — the viewer's own signup (with any partner
 * invite and the partner's progress) and the accepted roster, when it's
 * visible. Signups are managed in Admin › Events (`/api/admin/signups`).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const eventId = parseInt(id, 10);
  if (isNaN(eventId)) {
    return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  }

  const serviceClient = getServerServiceClient();

  const { data: event, error: eventError } = await serviceClient
    .from("events")
    .select(
      "event_id, visibility, signup_list_visible, requires_payment, signup_mode, deleted_at",
    )
    .eq("event_id", eventId)
    .is("deleted_at", null)
    .maybeSingle();

  if (eventError) {
    return NextResponse.json({ error: eventError.message }, { status: 500 });
  }
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const authorization = request.headers.get("authorization");
  const [playerId, adminFlag] = await Promise.all([
    resolveCallerPlayerId(authorization),
    isAdminUser(authorization),
  ]);

  if (event.visibility === "draft" && !adminFlag) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const signupMode: "individual" | "paired" =
    event.signup_mode === "paired" ? "paired" : "individual";

  // Every live pair for the event: the viewer's own state and the roster's pairs.
  const { data: livePairRows } = await serviceClient
    .from("event_signup_pairs")
    .select(
      "id, event_id, initiator_player_id, invitee_player_id, status, responded_at, created_at",
    )
    .eq("event_id", eventId)
    .in("status", ["pending", "accepted"])
    .order("created_at", { ascending: false });

  const livePairs = (livePairRows ?? []) as PairRow[];
  const pairMembers = await loadPlayers(
    serviceClient,
    livePairs.flatMap((p) => [p.initiator_player_id, p.invitee_player_id]),
  );

  let viewerSignup: {
    id: string;
    status: EventSignupStatus;
    looking_for_partner: boolean;
    pair: PairPartnerView | null;
    /** an admin has recorded a payment for this signup */
    paid: boolean;
  } | null = null;
  let viewerIncomingInvite: PairPartnerView | null = null;

  if (playerId !== null) {
    const { data: viewerRow } = await serviceClient
      .from("signups_events")
      .select("id, status, pair_id, looking_for_partner")
      .eq("event_id", eventId)
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const viewerPair =
      livePairs.find(
        (p) =>
          p.initiator_player_id === playerId || p.invitee_player_id === playerId,
      ) ?? null;

    if (viewerRow) {
      let viewerPaid = false;
      if (event.requires_payment) {
        const { count } = await serviceClient
          .from("payments")
          .select("signup_id", { count: "exact", head: true })
          .eq("signup_id", viewerRow.id)
          .eq("status", "paid");
        viewerPaid = (count ?? 0) > 0;
      }
      viewerSignup = {
        paid: viewerPaid,
        id: viewerRow.id as string,
        status: viewerRow.status as EventSignupStatus,
        looking_for_partner: Boolean(viewerRow.looking_for_partner),
        pair: viewerPair ? toPartnerView(viewerPair, playerId, pairMembers) : null,
      };
    }

    // An invite the viewer must reply to. Reported separately from viewerSignup
    // because the invitee usually has no signup row of their own yet.
    const hasLiveSignup =
      viewerSignup !== null && viewerSignup.status !== "cancelled";
    if (
      viewerPair &&
      viewerPair.status === "pending" &&
      viewerPair.invitee_player_id === playerId &&
      !hasLiveSignup
    ) {
      viewerIncomingInvite = toPartnerView(viewerPair, playerId, pairMembers);
    }
  }

  const acceptedPairIds = new Set(
    livePairs.filter((p) => p.status === "accepted").map((p) => p.id),
  );

  // The confirmed partner's own progress (status, paid), so the viewer can see it.
  let partnerStatus: { status: EventSignupStatus; paid: boolean } | null = null;
  const partnerId =
    viewerSignup?.pair?.status === "accepted" ? viewerSignup.pair.partner?.player_id ?? null : null;
  if (partnerId != null) {
    const { data: partnerRow } = await serviceClient
      .from("signups_events")
      .select("id, status")
      .eq("event_id", eventId)
      .eq("player_id", partnerId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (partnerRow) {
      let paid = false;
      if (event.requires_payment) {
        const { count } = await serviceClient
          .from("payments")
          .select("signup_id", { count: "exact", head: true })
          .eq("signup_id", partnerRow.id)
          .eq("status", "paid");
        paid = (count ?? 0) > 0;
      }
      partnerStatus = { status: partnerRow.status as EventSignupStatus, paid };
    }
  }

  // Admins see the roster even when it's hidden from everyone else.
  if (!event.signup_list_visible && !adminFlag) {
    return NextResponse.json({
      signupMode,
      signupListVisible: false,
      viewerSignup,
      viewerIncomingInvite,
      partnerStatus,
      hidden: true,
      roster: [],
    });
  }

  const { data: acceptedRows, error: acceptedError } = await serviceClient
    .from("signups_events")
    .select("player_id,pair_id,player:player_id(player_id,name,nickname,image_link)")
    .eq("event_id", eventId)
    .eq("status", "accepted");

  if (acceptedError) {
    return NextResponse.json({ error: acceptedError.message }, { status: 500 });
  }

  const acceptedPlayerRows = (acceptedRows ?? []) as unknown as SignupPlayerRow[];
  const latestRatingByPlayer = await fetchLatestRatingsByPlayerIds(
    serviceClient,
    acceptedPlayerRows.map((row) => row.player_id).filter((id): id is number => id != null),
  );

  // Public roster: identity is members-only (see src/lib/playerPrivacy.ts).
  const viewerIsMember =
    adminFlag || playerId !== null || (await callerIsMember(authorization));
  const roster = acceptedPlayerRows.map((row) => {
    const player = row.player
      ? maskPlayerForViewer(row.player, viewerIsMember)
      : null;
    return {
    player_id: row.player_id,
    name: player?.name ?? null,
    nickname: player?.nickname ?? null,
    image_link: player?.image_link ?? null,
    latest_rating:
      row.player_id != null
        ? latestRatingByPlayer.get(String(row.player_id)) ?? null
        : null,
    pair_id: row.pair_id && acceptedPairIds.has(row.pair_id) ? row.pair_id : null,
    };
  });

  return NextResponse.json({
    signupMode,
    signupListVisible: event.signup_list_visible,
    viewerSignup,
    viewerIncomingInvite,
    partnerStatus,
    roster,
  });
}
