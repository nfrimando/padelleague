import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import type { CourtPatch, VenuePatch } from "@/lib/courts/inputs";
import { deleteVenue, logRevision, saveCourtList, updateVenue, type CourtSnapshot } from "@/lib/courts/write";
import { bad, dbError, readJson, revalidateCourts } from "../../_lib";

type Ctx = { params: Promise<{ id: string }> };

// Undo a live edit. Body: { action: "revert" }.
//   edit   → restores the fields' previous values (logged as a new admin edit)
//   courts → restores the previous court list
//   create → deletes the club (refused while league matches or sites point at it)
export async function POST(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson(request);
  if (body?.action !== "revert") return bad("Unknown action.");
  const db = auth.supabase;

  const { data: rev, error } = await db
    .from("venue_revisions")
    .select("id,venue_id,kind,before,after,reverted_at")
    .eq("id", Number(id))
    .maybeSingle();
  if (error) return dbError("read revision", error);
  if (!rev) return bad("Edit not found.", undefined, 404);
  if (rev.reverted_at) return bad("This edit was already undone.", undefined, 409);
  const venueId = rev.venue_id as string;

  if (rev.kind === "create") {
    const res = await deleteVenue(db, venueId);
    if (!res.ok) return bad(res.error, undefined, res.status);
    // The revision row cascades away with the venue.
    revalidateCourts(venueId);
    return NextResponse.json({ ok: true, deleted: venueId });
  }

  if (rev.kind === "edit") {
    const res = await updateVenue(db, venueId, (rev.before ?? {}) as VenuePatch, {
      userId: auth.userId, isAdmin: true, recordRename: true, via: `undo of edit #${rev.id}`,
    });
    if (!res.ok) return bad(res.error, undefined, res.status);
  } else if (rev.kind === "courts") {
    const before = (Array.isArray(rev.before) ? rev.before : []) as CourtSnapshot[];
    const res = await saveCourtList(db, venueId, before as CourtPatch[], { keepNotes: false });
    if (!res.ok) return bad(res.error, undefined, res.status);
    await logRevision(db, { venueId, userId: auth.userId, isAdmin: true, kind: "courts", before: res.before, after: res.after });
  } else {
    return bad("Unknown edit kind.");
  }

  const { error: markError } = await db
    .from("venue_revisions")
    .update({ reverted_at: new Date().toISOString(), reverted_by: auth.userId })
    .eq("id", rev.id);
  if (markError) console.error("[admin/courts] mark reverted:", markError);

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true });
}
