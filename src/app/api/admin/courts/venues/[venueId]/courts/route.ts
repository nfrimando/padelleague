import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { assignCourtIds, validateCourts } from "@/lib/courts/inputs";
import { bad, dbError, readJson, revalidateCourts } from "../../../_lib";

type Ctx = { params: Promise<{ venueId: string }> };

// Replace a venue's court list. Body: { courts: CourtForm[] }. Rows keep their court_id;
// new rows get "<venue>-<n>"; courts missing from the list are deleted.
export async function PUT(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const body = await readJson(request);
  if (!body) return bad("Invalid request.");

  const v = validateCourts(body.courts);
  if (!v.ok) return bad("Please check the highlighted courts.", { errors: v.errors });

  const db = auth.supabase;
  const [{ data: venue }, { data: allIds, error: idsError }] = await Promise.all([
    db.from("venues").select("venue_id").eq("venue_id", venueId).maybeSingle(),
    db.from("courts").select("court_id,venue_id").range(0, 9999),
  ]);
  if (!venue) return bad("Venue not found.", undefined, 404);
  if (idsError) return dbError("read courts", idsError);

  const rows = (allIds ?? []) as { court_id: string; venue_id: string }[];
  const mine = new Set(rows.filter((r) => r.venue_id === venueId).map((r) => r.court_id));
  const foreign = v.value.find((c) => c.court_id && !mine.has(c.court_id) && rows.some((r) => r.court_id === c.court_id));
  if (foreign) return bad(`Court ${foreign.court_id} belongs to another venue.`);

  const ids = assignCourtIds(venueId, v.value, rows.map((r) => r.court_id));
  const upserts = v.value.map((c, i) => ({ ...c, court_id: ids[i], venue_id: venueId }));
  const removed = [...mine].filter((id) => !ids.includes(id));

  if (upserts.length) {
    const { error } = await db.from("courts").upsert(upserts, { onConflict: "court_id" });
    if (error) return dbError("save courts", error);
  }
  if (removed.length) {
    const { error } = await db.from("courts").delete().in("court_id", removed);
    if (error) return dbError("delete courts", error);
  }

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, saved: upserts.length, removed: removed.length });
}
