import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { validateVenueForm } from "@/lib/courts/inputs";
import { bad, dbError, readJson, revalidateCourts } from "../../_lib";

type Ctx = { params: Promise<{ venueId: string }> };

function thisMonth(): string {
  const now = new Date(Date.now() + 8 * 3600 * 1000); // Asia/Manila
  return `${now.toISOString().slice(0, 7)}-01`;
}

// Update a venue. Body: { form: VenueForm (only changed keys), recordRename?: boolean }.
// A name change keeps the old name in venue_names and logs a Renamed event unless recordRename is false.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const body = await readJson(request);
  if (!body) return bad("Invalid request.");

  const v = validateVenueForm((body.form ?? {}) as Record<string, unknown>);
  if (!v.ok) return bad("Please check the highlighted fields.", { errors: v.errors });
  if (Object.keys(v.value).length === 0) return NextResponse.json({ ok: true, changed: 0 });

  const db = auth.supabase;
  const { data: current, error: readError } = await db.from("venues").select("name").eq("venue_id", venueId).maybeSingle();
  if (readError) return dbError("read venue", readError);
  if (!current) return bad("Venue not found.", undefined, 404);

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

  const { error } = await db.from("venues").update(v.value).eq("venue_id", venueId);
  if (error) return dbError("update venue", error);

  const renamed = v.value.name && v.value.name !== current.name;
  if (renamed && body.recordRename !== false) {
    const month = thisMonth();
    const { error: nameError } = await db.from("venue_names").insert({
      venue_id: venueId, name: current.name, used_until: month, used_until_precision: "Month",
    });
    if (nameError) console.error("[admin/courts] record old name:", nameError);
    const { error: histError } = await db.from("venue_status_history").insert({
      venue_id: venueId, event: "Renamed", event_date: month, date_precision: "Month",
      detail: `${current.name} → ${v.value.name} (Admin › Courts)`,
    });
    if (histError) console.error("[admin/courts] rename history:", histError);
  }

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, changed: Object.keys(v.value).length });
}
