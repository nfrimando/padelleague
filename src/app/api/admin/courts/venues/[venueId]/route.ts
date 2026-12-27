import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { validateVenueForm } from "@/lib/courts/inputs";
import { deleteVenue, logRevision, sameCourts, setCourtStatuses, updateVenue } from "@/lib/courts/write";
import { VENUE_STATUSES, type VenueStatus } from "@/lib/courts/types";
import { bad, dbError, readJson, revalidateCourts } from "../../_lib";

type Ctx = { params: Promise<{ venueId: string }> };

// Update a venue. Body: { form?: VenueForm (only changed keys), recordRename?: boolean, verified?: boolean }.
// A name change keeps the old name in venue_names and logs a Renamed event unless recordRename is false.
// `verified` sets or clears the verified badge (verified clubs are locked for community edits).
// `court_statuses` ({ court_id: status }) moves courts along with a club's status change; the
// admin confirms them first (see courtsFollowingVenue).
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const body = await readJson(request);
  if (!body) return bad("Invalid request.");
  const db = auth.supabase;

  if (typeof body.verified === "boolean") {
    const { data, error } = await db
      .from("venues")
      .update(body.verified ? { verified_at: new Date().toISOString(), verified_by: auth.userId } : { verified_at: null, verified_by: null })
      .eq("venue_id", venueId)
      .select("venue_id,verified_at");
    if (error) return dbError("verify venue", error);
    if (!data?.length) return bad("Venue not found.", undefined, 404);
    revalidateCourts(venueId);
    if (!body.form) return NextResponse.json({ ok: true, verified_at: data[0].verified_at ?? null });
  }

  const v = validateVenueForm((body.form ?? {}) as Record<string, unknown>);
  if (!v.ok) return bad("Please check the highlighted fields.", { errors: v.errors });
  const courtStatuses = parseCourtStatuses(body.court_statuses);
  if (courtStatuses === "invalid") return bad("Invalid court statuses.");
  if (Object.keys(v.value).length === 0) return NextResponse.json({ ok: true, changed: 0 });

  // Sites are one level deep (the DB enforces it too; this gives a readable message).
  if (v.value.parent_venue_id) {
    const parentId = v.value.parent_venue_id;
    if (parentId === venueId) return bad("A venue can't be a site of itself.", { errors: { parent_venue_id: "Choose another club." } });
    const [{ data: parent }, { count: kids }] = await Promise.all([
      db.from("venues").select("parent_venue_id").eq("venue_id", parentId).maybeSingle(),
      db.from("venues").select("venue_id", { count: "exact", head: true }).eq("parent_venue_id", venueId),
    ]);
    if (!parent) return bad("That club doesn't exist.", { errors: { parent_venue_id: "Choose a club." } });
    if (parent.parent_venue_id) return bad("That venue is itself a site.", { errors: { parent_venue_id: "Choose the main club." } });
    if ((kids ?? 0) > 0) return bad("This venue has sites of its own, so it can't become a site.", { errors: { parent_venue_id: "Remove its sites first." } });
  }

  const res = await updateVenue(db, venueId, v.value, {
    userId: auth.userId,
    isAdmin: true,
    recordRename: body.recordRename !== false,
    via: "Admin › Courts",
  });
  if (!res.ok) return bad(res.error, undefined, res.status);

  let courtsChanged = 0;
  if (courtStatuses && Object.keys(courtStatuses).length) {
    const courts = await setCourtStatuses(db, venueId, courtStatuses);
    if (!courts.ok) {
      revalidateCourts(venueId);
      return bad(`The venue was saved, but its courts weren't: ${courts.error}`, undefined, courts.status);
    }
    if (!sameCourts(courts.before, courts.after)) {
      await logRevision(db, { venueId, userId: auth.userId, isAdmin: true, kind: "courts", before: courts.before, after: courts.after });
      courtsChanged = courts.after.filter((c, i) => c.status !== courts.before[i].status).length;
    }
  }

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, changed: res.changed, courtsChanged });
}

function parseCourtStatuses(raw: unknown): Record<string, VenueStatus> | null | "invalid" {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return "invalid";
  const out: Record<string, VenueStatus> = {};
  for (const [id, status] of Object.entries(raw as Record<string, unknown>)) {
    if (!VENUE_STATUSES.includes(status as VenueStatus)) return "invalid";
    out[id] = status as VenueStatus;
  }
  return out;
}

// Delete a venue added by mistake (a duplicate, a test). A real club that shut down is marked
// Closed instead, so its page and history stay. Refused while league matches or sites point at it.
export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const res = await deleteVenue(auth.supabase, venueId);
  if (!res.ok) return bad(res.error, undefined, res.status);
  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, deleted: venueId });
}
