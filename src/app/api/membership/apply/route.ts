import { NextResponse } from "next/server";
import {
  getServerServiceClient,
  getServerUserClient,
} from "@/app/api/_lib/supabase";
import { notifyNewMemberApplication } from "@/lib/email/notifications/newMemberApplication";
import { inviteRaters } from "@/app/api/assessments/_lib/invite";

function normalizeString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function POST(request: Request) {
  let body: {
    name?: unknown;
    nickname?: unknown;
    contact?: unknown;
    email?: unknown;
    referrer_ids?: unknown;
    applicant_image_url?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = normalizeString(body.name);
  const nickname = normalizeString(body.nickname);
  const contact = normalizeString(body.contact);
  let email = normalizeString(body.email);
  const applicantImageUrl = normalizeString(body.applicant_image_url);

  const referrerIds: number[] = Array.isArray(body.referrer_ids)
    ? body.referrer_ids.filter(
        (id): id is number => typeof id === "number" && Number.isFinite(id),
      )
    : [];

  if (!name || !nickname || !contact) {
    return NextResponse.json(
      { error: "name, nickname, and contact are required." },
      { status: 400 },
    );
  }

  if (referrerIds.length === 0) {
    return NextResponse.json(
      { error: "At least one referrer_id is required." },
      { status: 400 },
    );
  }

  // Optional auth: if a valid bearer token is present, prefer the verified email
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    try {
      const userClient = getServerUserClient(authorization);
      const {
        data: { user },
      } = await userClient.auth.getUser();
      if (user?.email) {
        email = user.email;
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid authorization token." },
        { status: 401 },
      );
    }
  }

  let serviceClient;
  try {
    serviceClient = getServerServiceClient();
  } catch (error) {
    console.error("Failed to initialize service Supabase client:", error);
    return NextResponse.json(
      { error: "Server misconfiguration." },
      { status: 500 },
    );
  }

  const { data, error } = await serviceClient
    .from("signups_players")
    .insert({
      player_id: null,
      status: "registered",
      applicant_name: name,
      applicant_nickname: nickname,
      applicant_contact: contact,
      applicant_email: email,
      applicant_image_url: applicantImageUrl,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("Failed to create membership application:", error?.message);
    return NextResponse.json(
      { error: "Failed to submit membership application." },
      { status: 500 },
    );
  }

  const signupId = data.id as string;
  const uniqueReferrerIds = [...new Set(referrerIds)];

  // The application's peer assessment: its named referrers are the raters.
  const { data: assessment, error: assessmentError } = await serviceClient
    .from("assessments")
    .insert({ kind: "applicant", application_id: signupId })
    .select("id, kind, rating_at_request")
    .single();

  if (assessmentError || !assessment) {
    console.error("Failed to create the application's assessment:", assessmentError?.message);
  } else {
    const { error: raterError } = await serviceClient.from("assessment_raters").insert(
      uniqueReferrerIds.map((raterPlayerId) => ({
        assessment_id: assessment.id,
        rater_player_id: raterPlayerId,
        invited: true,
      })),
    );
    if (raterError) console.error("Failed to insert raters:", raterError.message);
  }

  await notifyNewMemberApplication({ name, nickname, email, contact }).catch(
    (err) => console.error("[email] notifyNewMemberApplication failed:", err),
  );

  if (assessment) {
    await inviteRaters(
      serviceClient,
      { id: assessment.id as number, kind: "applicant", rating_at_request: null },
      { name, nickname, image_link: applicantImageUrl, email, contact },
      uniqueReferrerIds,
    );
  }

  return NextResponse.json({ applied: true, signup_id: signupId }, { status: 201 });
}
