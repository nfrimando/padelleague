import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { VENUE_PHOTOS_BUCKET } from "@/lib/courts/photos";
import { bad, dbError, readJson, revalidateCourts } from "../../_lib";

type Ctx = { params: Promise<{ id: string }> };

// Moderate a photo. Body: { action: "approve" | "reject" | "cover" | "uncover" | "focus", x?, y? }.
// Reject deletes the file and the row. Cover implies approve and replaces the venue's cover.
// Focus sets the focal point (object-position percentages) used by every crop of the photo.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return bad("Bad id.");
  const body = await readJson(request);
  const action = body?.action;
  if (!["approve", "reject", "cover", "uncover", "focus"].includes(String(action))) return bad("Unknown action.");

  const db = auth.supabase;
  const { data: photo, error } = await db.from("venue_photos").select("id,venue_id,storage_path").eq("id", id).maybeSingle();
  if (error) return dbError("read photo", error);
  if (!photo) return bad("Photo not found.", undefined, 404);
  const now = new Date().toISOString();

  if (action === "focus") {
    const pct = (v: unknown) => {
      const n = Math.round(Number(v));
      return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
    };
    const x = pct(body?.x);
    const y = pct(body?.y);
    if (x === null || y === null) return bad("Focus must be two numbers from 0 to 100.");
    const { error: upError } = await db.from("venue_photos").update({ focus_x: x, focus_y: y }).eq("id", id);
    if (upError) return dbError("set focus", upError);
  } else if (action === "reject") {
    const { error: rmError } = await db.storage.from(VENUE_PHOTOS_BUCKET).remove([photo.storage_path]);
    if (rmError) console.error("[admin/courts] remove photo file:", rmError);
    const { error: delError } = await db.from("venue_photos").delete().eq("id", id);
    if (delError) return dbError("delete photo", delError);
  } else if (action === "approve") {
    const { error: upError } = await db.from("venue_photos").update({ status: "approved", reviewed_at: now }).eq("id", id);
    if (upError) return dbError("approve photo", upError);
  } else if (action === "cover") {
    const { error: clearError } = await db.from("venue_photos").update({ is_cover: false }).eq("venue_id", photo.venue_id).eq("is_cover", true);
    if (clearError) return dbError("clear cover", clearError);
    const { error: upError } = await db
      .from("venue_photos")
      .update({ status: "approved", is_cover: true, reviewed_at: now })
      .eq("id", id);
    if (upError) return dbError("set cover", upError);
  } else {
    const { error: upError } = await db.from("venue_photos").update({ is_cover: false }).eq("id", id);
    if (upError) return dbError("unset cover", upError);
  }

  revalidateCourts(photo.venue_id);
  return NextResponse.json({ ok: true });
}
