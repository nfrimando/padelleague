import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { PHOTO_LIMITS } from "@/lib/courts/community";
import { cleanText } from "@/lib/courts/inputs";
import { VENUE_PHOTOS_BUCKET } from "@/lib/courts/photos";
import { bad, dbError, readJson, revalidateCourts } from "../../../_lib";

type Ctx = { params: Promise<{ venueId: string }> };

const dim = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 8000 ? n : null;
};

// Admin upload, step 1: reserve a photo row and get a signed upload URL.
// Body: { type: "image/webp" | "image/jpeg", width, height, caption?, credit_name? }.
export async function POST(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const body = await readJson(request);
  if (!body) return bad("Invalid request.");
  const ext = body.type === "image/webp" ? "webp" : body.type === "image/jpeg" ? "jpg" : null;
  if (!ext) return bad("Photos must be JPEG or WebP.");

  const db = auth.supabase;
  const { data: venue, error: venueError } = await db.from("venues").select("venue_id").eq("venue_id", venueId).maybeSingle();
  if (venueError) return dbError("read venue", venueError);
  if (!venue) return bad("Venue not found.", undefined, 404);

  const path = `${venueId}/${randomUUID()}.${ext}`;
  const { data: row, error } = await db
    .from("venue_photos")
    .insert({
      venue_id: venueId,
      storage_path: path,
      width: dim(body.width),
      height: dim(body.height),
      caption: cleanText(body.caption, PHOTO_LIMITS.caption),
      credit_name: cleanText(body.credit_name, PHOTO_LIMITS.credit),
      user_id: auth.userId,
      status: "uploading",
    })
    .select("id")
    .single();
  if (error || !row) return dbError("reserve photo", error);

  const { data: signed, error: signError } = await db.storage.from(VENUE_PHOTOS_BUCKET).createSignedUploadUrl(path);
  if (signError || !signed) {
    await db.from("venue_photos").delete().eq("id", row.id);
    return dbError("signed upload url", signError);
  }
  return NextResponse.json({ id: row.id, path, token: signed.token });
}

// Admin upload, step 2: confirm the file arrived. It's published at once; the venue's first
// photo also becomes its cover. Body: { id }.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const id = Number((await readJson(request))?.id);
  if (!Number.isInteger(id) || id <= 0) return bad("Bad id.");

  const db = auth.supabase;
  const { data: photo, error } = await db
    .from("venue_photos")
    .select("id,storage_path,status")
    .eq("id", id)
    .eq("venue_id", venueId)
    .maybeSingle();
  if (error) return dbError("read photo", error);
  if (!photo || photo.status !== "uploading") return bad("Upload not found.", undefined, 404);

  const [folder, file] = String(photo.storage_path).split("/");
  const { data: found } = await db.storage.from(VENUE_PHOTOS_BUCKET).list(folder, { search: file, limit: 1 });
  if (!found?.some((f) => f.name === file)) return bad("The file didn't arrive. Please try again.", undefined, 409);

  const { count, error: coverError } = await db
    .from("venue_photos")
    .select("id", { count: "exact", head: true })
    .eq("venue_id", venueId)
    .eq("is_cover", true);
  if (coverError) return dbError("read cover", coverError);
  const isCover = (count ?? 0) === 0;

  const { error: upError } = await db
    .from("venue_photos")
    .update({ status: "approved", is_cover: isCover, reviewed_at: new Date().toISOString() })
    .eq("id", id);
  if (upError) return dbError("publish photo", upError);

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, is_cover: isCover });
}
