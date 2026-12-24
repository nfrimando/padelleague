import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { getServerServiceClient, getServerUserClient } from "@/app/api/_lib/supabase";
import { FIELD_LABELS, type VenueForm } from "@/lib/courts/inputs";
import { SUBMISSION_LIMITS, validateSubmission } from "@/lib/courts/submission";
import { notifyVenueSubmission } from "@/lib/email/notifications/venueSubmission";

// Public endpoint for "Suggest an edit" / "Add a missing club".
// Spam protection without a third-party service:
//   1. honeypot field ("website") must be empty
//   2. the form must have been open at least a few seconds
//   3. at most N submissions per hashed IP per hour, and a global hourly cap
// The raw IP is never stored: only an HMAC keyed with a server-only secret.

const MAX_BODY_BYTES = 16 * 1024;

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "unknown").trim();
}

function hashIp(ip: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return createHmac("sha256", `courts-ip:${secret}`).update(ip).digest("hex").slice(0, 32);
}

export async function POST(request: Request) {
  const len = Number(request.headers.get("content-length") ?? 0);
  if (len > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "That's too long." }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "That's too long." }, { status: 413 });
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // 1. Honeypot: pretend success so bots learn nothing.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true });
  }
  // 2. Too fast to be a person.
  const elapsed = Number(body.elapsed_ms);
  if (!Number.isFinite(elapsed) || elapsed < SUBMISSION_LIMITS.minFillSeconds * 1000) {
    return NextResponse.json({ error: "That was quick! Please take a moment and send it again." }, { status: 400 });
  }

  // Signed-in callers may send structured changes (`proposed`); they're credited by user id.
  let userId: string | null = null;
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    try {
      const { data } = await getServerUserClient(authorization).auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }
  }

  const v = validateSubmission(body, { allowProposed: !!userId });
  if (!v.ok) {
    return NextResponse.json({ error: "Please check the highlighted fields.", errors: v.errors }, { status: 400 });
  }

  let db;
  try {
    db = getServerServiceClient();
  } catch (e) {
    console.error("[courts] service client unavailable:", e);
    return NextResponse.json({ error: "Suggestions are unavailable right now." }, { status: 503 });
  }

  // 3. Rate limits.
  const ipHash = hashIp(clientIp(request));
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const [mine, all] = await Promise.all([
    db.from("venue_submissions").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("submitted_at", since),
    db.from("venue_submissions").select("id", { count: "exact", head: true }).gte("submitted_at", since),
  ]);
  if (mine.error || all.error) {
    console.error("[courts] rate-limit check failed:", mine.error ?? all.error);
    return NextResponse.json({ error: "Suggestions are unavailable right now." }, { status: 503 });
  }
  if ((mine.count ?? 0) >= SUBMISSION_LIMITS.perIpPerHour || (all.count ?? 0) >= SUBMISSION_LIMITS.globalPerHour) {
    return NextResponse.json({ error: "Too many suggestions in the last hour. Please try again later." }, { status: 429 });
  }

  // The venue must exist (an unknown id would fail the FK anyway; this gives a clean message).
  let venueName = v.value.new_venue_name ?? "";
  if (v.value.venue_id) {
    const { data: venue, error } = await db.from("venues").select("name").eq("venue_id", v.value.venue_id).maybeSingle();
    if (error || !venue) {
      return NextResponse.json({ error: "That venue wasn't found.", errors: { venue_id: "Unknown venue." } }, { status: 400 });
    }
    venueName = venue.name ?? v.value.venue_id;
  }

  const { data: inserted, error: insertError } = await db
    .from("venue_submissions")
    .insert({ ...v.value, user_id: userId, ip_hash: ipHash }) // review_status defaults to 'New' in the DB
    .select("id")
    .single();
  if (insertError || !inserted) {
    console.error("[courts] insert failed:", insertError);
    return NextResponse.json({ error: "Couldn't save your suggestion. Please try again." }, { status: 500 });
  }

  await notifyVenueSubmission({
    id: inserted.id,
    venueName,
    venueId: v.value.venue_id,
    changeType: v.value.change_type,
    details: v.value.details ?? "",
    sourceUrl: v.value.source_url,
    contact: v.value.contact_private,
    proposed: v.value.proposed
      ? Object.fromEntries(Object.entries(v.value.proposed).map(([k, val]) => [FIELD_LABELS[k as keyof VenueForm] ?? k, val]))
      : null,
  }).catch((err) => console.error("[email] notifyVenueSubmission", err));

  return NextResponse.json({ ok: true });
}
