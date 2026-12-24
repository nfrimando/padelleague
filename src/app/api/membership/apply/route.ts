import { NextResponse } from "next/server";
import {
  getServerServiceClient,
  getServerUserClient,
} from "@/app/api/_lib/supabase";
import { selectPlayerForUser } from "@/app/api/_lib/currentPlayer";
import { notifyNewMemberApplication } from "@/lib/email/notifications/newMemberApplication";
import { inviteRaters } from "@/app/api/assessments/_lib/invite";
import { MIN_REFERRERS, validateApplication } from "@/lib/membership/apply";

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * POST /api/membership/apply — a new member application (no sign-in needed).
 *
 * - Signed in, for yourself: the account's email becomes the applicant's, so approval links it.
 * - For someone else (`for_someone_else`): the auth email is never used; the optional `email`
 *   is the applicant's, and the sender is recorded (`submitted_by_*`).
 * - The named members (2+) become the application's raters and are emailed.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const forSomeoneElse = body.for_someone_else === true;
  const referrerIds: number[] = Array.isArray(body.referrer_ids)
    ? body.referrer_ids.filter((id): id is number => typeof id === "number" && Number.isFinite(id))
    : [];
  const applicantImageUrl = str(body.applicant_image_url).trim() || null;

  let serviceClient;
  try {
    serviceClient = getServerServiceClient();
  } catch (error) {
    console.error("Failed to initialize service Supabase client:", error);
    return NextResponse.json({ error: "Server misconfiguration." }, { status: 500 });
  }

  // Optional auth.
  let authEmail: string | null = null;
  let authUserId: string | null = null;
  let authName: string | null = null;
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    try {
      const {
        data: { user },
      } = await getServerUserClient(authorization).auth.getUser();
      authEmail = user?.email?.trim() || null;
      authUserId = user?.id ?? null;
      authName = (user?.user_metadata?.full_name as string | undefined)?.trim() || null;
    } catch {
      return NextResponse.json({ error: "Invalid authorization token." }, { status: 401 });
    }
  }

  // The signed-in sender's own player row, if any.
  let sender: { player_id: number; nickname: string | null; name: string | null } | null = null;
  if (authUserId) {
    const { data } = await selectPlayerForUser(
      serviceClient,
      { id: authUserId, email: authEmail },
      "player_id, nickname, name",
    );
    if (data) {
      sender = {
        player_id: Number(data.player_id),
        nickname: (data.nickname as string | null) ?? null,
        name: (data.name as string | null) ?? null,
      };
    }
  }

  const checked = validateApplication({
    name: str(body.name),
    nickname: str(body.nickname),
    // `contact` is what the old form sent ("+63 917…").
    phone: str(body.phone) || str(body.contact),
    countryCode: str(body.country_code) || undefined,
    referrerIds,
    email: forSomeoneElse ? str(body.email) : authEmail ?? str(body.email),
    forSomeoneElse,
    submittedByName: str(body.submitted_by_name) || authName,
    submitterIsMember: sender !== null,
  });
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
  const app = checked.value;

  if (!forSomeoneElse && authEmail) {
    if (sender) {
      return NextResponse.json(
        { error: "Your account is already linked to a player. You're a member already.", code: "already_member" },
        { status: 409 },
      );
    }
    const { data: open } = await serviceClient
      .from("signups_players")
      .select("id")
      .eq("applicant_email", authEmail)
      .eq("status", "registered")
      .is("player_id", null)
      .limit(1)
      .maybeSingle();
    if (open) {
      return NextResponse.json(
        { error: "You already have an application in review.", code: "already_applied" },
        { status: 409 },
      );
    }
  }

  // Raters must be real league players. Those with an account rate on /assess (and are
  // emailed); those without one are asked on WhatsApp and an admin enters their rating.
  const { data: raterRows, error: raterLookupError } = await serviceClient
    .from("players")
    .select("player_id")
    .in("player_id", app.referrerIds);
  if (raterLookupError) {
    console.error("Failed to look up raters:", raterLookupError.message);
    return NextResponse.json({ error: "Failed to submit membership application." }, { status: 500 });
  }
  const raterIds = (raterRows ?? []).map((r) => Number(r.player_id));
  if (raterIds.length < MIN_REFERRERS) {
    return NextResponse.json(
      { error: `Pick at least ${MIN_REFERRERS} league members you've played with.` },
      { status: 400 },
    );
  }

  const submittedByName = forSomeoneElse ? (sender?.nickname ?? sender?.name ?? app.submittedByName) : null;

  const { data, error } = await serviceClient
    .from("signups_players")
    .insert({
      player_id: null,
      status: "registered",
      applicant_name: app.name,
      applicant_nickname: app.nickname,
      applicant_contact: app.contact,
      applicant_email: app.email,
      applicant_image_url: applicantImageUrl,
      submitted_by_player_id: forSomeoneElse ? (sender?.player_id ?? null) : null,
      submitted_by_name: submittedByName,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("Failed to create membership application:", error?.message);
    return NextResponse.json({ error: "Failed to submit membership application." }, { status: 500 });
  }

  const signupId = data.id as string;

  // The application's peer assessment: its named members are the raters.
  const { data: assessment, error: assessmentError } = await serviceClient
    .from("assessments")
    .insert({ kind: "applicant", application_id: signupId })
    .select("id, kind, rating_at_request")
    .single();

  if (assessmentError || !assessment) {
    console.error("Failed to create the application's assessment:", assessmentError?.message);
  } else {
    const { error: raterError } = await serviceClient.from("assessment_raters").insert(
      raterIds.map((raterPlayerId) => ({
        assessment_id: assessment.id,
        rater_player_id: raterPlayerId,
        invited: true,
      })),
    );
    if (raterError) console.error("Failed to insert raters:", raterError.message);
  }

  await notifyNewMemberApplication({
    name: app.name,
    nickname: app.nickname,
    email: app.email,
    contact: app.contact,
    submittedBy: submittedByName,
  }).catch((err) => console.error("[email] notifyNewMemberApplication failed:", err));

  if (assessment) {
    await inviteRaters(
      serviceClient,
      { id: assessment.id as number, kind: "applicant", rating_at_request: null },
      { name: app.name, nickname: app.nickname, image_link: applicantImageUrl, email: app.email, contact: app.contact },
      raterIds,
    );
  }

  return NextResponse.json({ applied: true, signup_id: signupId }, { status: 201 });
}
