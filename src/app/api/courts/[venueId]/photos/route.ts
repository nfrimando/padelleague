import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PHOTO_LIMITS } from "@/lib/courts/community";
import { cleanText } from "@/lib/courts/inputs";
import { VENUE_PHOTOS_BUCKET } from "@/lib/courts/photos";
import { notifyVenueSubmission } from "@/lib/email/notifications/venueSubmission";
import { getCourtsCaller, readBody, venueExists } from "../../_lib/user";

type Ctx = { params: Promise<{ venueId: string }> };

const dim = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 8000 ? n : null;
};

// Step 1: reserve a photo and get a signed upload URL.
// Body: { caption?, credit_name?, type: "image/webp" | "image/jpeg", width, height }.
export async function POST(request: Request, { params }: Ctx) {
  const auth = await getCourtsCaller(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const { user, player, db } = auth.caller;
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (!(await venueExists(db, venueId))) return NextResponse.json({ error: "That venue wasn't found." }, { status: 404 });

  const ext = body.type === "image/webp" ? "webp" : body.type === "image/jpeg" ? "jpg" : null;
  if (!ext) return NextResponse.json({ error: "Photos must be JPEG or WebP." }, { status: 400 });
  const caption = cleanText(body.caption, PHOTO_LIMITS.caption);
  const credit = cleanText(body.credit_name, PHOTO_LIMITS.credit) ?? player?.nickname ?? null;

  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [today, pending] = await Promise.all([
    db.from("venue_photos").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since),
    db.from("venue_photos").select("id", { count: "exact", head: true }).eq("user_id", user.id).in("status", ["uploading", "pending"]),
  ]);
  if (today.error || pending.error) return NextResponse.json({ error: "Uploads are unavailable right now." }, { status: 503 });
  if ((today.count ?? 0) >= PHOTO_LIMITS.perDay || (pending.count ?? 0) >= PHOTO_LIMITS.pendingPerUser) {
    return NextResponse.json({ error: "You've sent a lot of photos. Please wait until they're reviewed." }, { status: 429 });
  }

  const path = `${venueId}/${randomUUID()}.${ext}`;
  const { data: row, error } = await db
    .from("venue_photos")
    .insert({
      venue_id: venueId, storage_path: path, width: dim(body.width), height: dim(body.height),
      caption, credit_name: credit, user_id: user.id, status: "uploading",
    })
    .select("id")
    .single();
  if (error || !row) {
    console.error("[courts] reserve photo:", error);
    return NextResponse.json({ error: "Couldn't start the upload." }, { status: 500 });
  }

  const { data: signed, error: signError } = await db.storage.from(VENUE_PHOTOS_BUCKET).createSignedUploadUrl(path);
  if (signError || !signed) {
    console.error("[courts] signed upload url:", signError);
    await db.from("venue_photos").delete().eq("id", row.id);
    return NextResponse.json({ error: "Couldn't start the upload." }, { status: 500 });
  }
  return NextResponse.json({ id: row.id, path, token: signed.token });
}

// Step 2: confirm the upload finished. Body: { id }. The photo then waits for an admin.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getCourtsCaller(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const { user, db } = auth.caller;
  const id = Number((await readBody(request))?.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const { data: photo } = await db
    .from("venue_photos")
    .select("id,storage_path,status,caption,credit_name")
    .eq("id", id)
    .eq("venue_id", venueId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!photo || photo.status !== "uploading") return NextResponse.json({ error: "Upload not found." }, { status: 404 });

  const [folder, file] = String(photo.storage_path).split("/");
  const { data: found } = await db.storage.from(VENUE_PHOTOS_BUCKET).list(folder, { search: file, limit: 1 });
  if (!found?.some((f) => f.name === file)) {
    return NextResponse.json({ error: "The file didn't arrive. Please try again." }, { status: 409 });
  }
  const { error } = await db.from("venue_photos").update({ status: "pending" }).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't confirm the upload." }, { status: 500 });

  const { data: venue } = await db.from("venues").select("name").eq("venue_id", venueId).maybeSingle();
  await notifyVenueSubmission({
    id,
    venueName: venue?.name ?? venueId,
    venueId,
    changeType: "Photo",
    details: [photo.caption, photo.credit_name ? `Credit: ${photo.credit_name}` : null].filter(Boolean).join("\n") || "New photo",
    sourceUrl: null,
    contact: null,
  }).catch((err) => console.error("[email] notifyVenueSubmission (photo)", err));

  return NextResponse.json({ ok: true });
}
