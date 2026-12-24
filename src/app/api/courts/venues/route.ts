import { NextResponse } from "next/server";
import { slugify } from "@/lib/courts/inputs";
import { revalidateCourts } from "@/lib/courts/revalidate";
import { courtCount, describeVenueChange, validateNewClub } from "@/lib/courts/wiki";
import { freeVenueId, logRevision } from "@/lib/courts/write";
import { getCourtsCaller, readBody } from "../_lib/user";
import { guardCommunityWrite, notifyEdit } from "../_lib/wiki";

// Add a club (wiki): any signed-in user. Name + location are required; the rest is optional.
// Body: { form: { name, location, …optional fields }, courts?: number, elapsed_ms, website }.
// Live at once; logged in venue_revisions so an admin can undo it.
export async function POST(request: Request) {
  const c = await getCourtsCaller(request);
  if (!c.ok) return c.response;
  const caller = c.caller;
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const v = validateNewClub(body.form);
  if (!v.ok) return NextResponse.json({ error: "Please check the highlighted fields.", errors: v.errors }, { status: 400 });

  const blocked = await guardCommunityWrite(caller, body, { creating: true });
  if (blocked) return blocked;

  const { db, user } = caller;
  const venueId = await freeVenueId(db, slugify(v.value.name ?? ""));
  if (!venueId) return NextResponse.json({ error: "Use a name with some letters or digits.", errors: { name: "Can't make a page address from this name." } }, { status: 400 });

  const { error } = await db.from("venues").insert({ venue_id: venueId, ...v.value, created_by: user.id });
  if (error) {
    console.error("[courts] create venue:", error);
    return NextResponse.json({ error: "Couldn't add the club. Please try again." }, { status: 500 });
  }

  const n = courtCount(body.courts);
  if (n > 0) {
    const rows = Array.from({ length: n }, (_, i) => ({
      court_id: `${venueId}-${i + 1}`, venue_id: venueId, court_label: `Court ${i + 1}`, status: v.value.status ?? "Open",
    }));
    const { error: courtsError } = await db.from("courts").insert(rows);
    if (courtsError) console.error("[courts] create courts:", courtsError);
  }

  const after = { ...v.value, ...(n ? { courts: n } : {}) };
  const revisionId = await logRevision(db, { venueId, userId: user.id, isAdmin: false, kind: "create", before: null, after });
  revalidateCourts(venueId);
  await notifyEdit(caller, { revisionId, kind: "create", venueId, venueName: v.value.name ?? venueId, changes: describeVenueChange(null, after) });

  return NextResponse.json({ ok: true, venue_id: venueId });
}
