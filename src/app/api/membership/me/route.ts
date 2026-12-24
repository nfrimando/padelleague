import { NextResponse } from "next/server";
import { getServerServiceClient, getServerUserClient } from "@/app/api/_lib/supabase";
import { selectPlayerForUser } from "@/app/api/_lib/currentPlayer";

export type MembershipStatus = {
  player: { player_id: number; nickname: string | null } | null;
  /** The account's latest profile claim. */
  claim: { status: "pending" | "approved" | "rejected"; nickname: string | null } | null;
  /** An application from this email that's still in review. */
  application: { submitted_at: string; nickname: string | null; invited: number; rated: number } | null;
};

/**
 * GET /api/membership/me — where the signed-in account stands with the league, for /join and
 * the dashboard: linked player, latest claim, or an application in review.
 */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  let email: string | null = null;
  let userId: string | null = null;
  try {
    const {
      data: { user },
    } = await getServerUserClient(authorization).auth.getUser();
    email = user?.email?.trim() || null;
    userId = user?.id ?? null;
  } catch {
    return NextResponse.json({ error: "Invalid authorization token." }, { status: 401 });
  }
  if (!email || !userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let client;
  try {
    client = getServerServiceClient();
  } catch (error) {
    console.error("Failed to initialize service Supabase client:", error);
    return NextResponse.json({ error: "Server misconfiguration." }, { status: 500 });
  }

  const [playerRes, claimRes, appRes] = await Promise.all([
    selectPlayerForUser(client, { id: userId, email }, "player_id, nickname"),
    client
      .from("player_claims")
      .select("status, player:players!player_id(nickname)")
      .eq("claimed_by_email", email)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client
      .from("signups_players")
      .select("id, created_at, applicant_nickname")
      .eq("applicant_email", email)
      .eq("status", "registered")
      .is("player_id", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const out: MembershipStatus = { player: null, claim: null, application: null };

  if (playerRes.data) {
    out.player = {
      player_id: Number(playerRes.data.player_id),
      nickname: (playerRes.data.nickname as string | null) ?? null,
    };
  }

  const claim = claimRes.data as { status: string; player: { nickname: string | null } | null } | null;
  if (claim && ["pending", "approved", "rejected"].includes(claim.status)) {
    out.claim = {
      status: claim.status as "pending" | "approved" | "rejected",
      nickname: claim.player?.nickname ?? null,
    };
  }

  if (appRes.data) {
    let invited = 0;
    let rated = 0;
    const { data: assessment } = await client
      .from("assessments")
      .select("id, status")
      .eq("application_id", appRes.data.id as string)
      .maybeSingle();
    if (assessment && assessment.status === "pending") {
      const { data: raters } = await client
        .from("assessment_raters")
        .select("rating")
        .eq("assessment_id", assessment.id as number);
      invited = raters?.length ?? 0;
      rated = (raters ?? []).filter((r) => r.rating != null).length;
    }
    // A cancelled or resolved assessment means the application is no longer in review.
    if (!assessment || assessment.status === "pending") {
      out.application = {
        submitted_at: appRes.data.created_at as string,
        nickname: (appRes.data.applicant_nickname as string | null) ?? null,
        invited,
        rated,
      };
    }
  }

  return NextResponse.json(out);
}
