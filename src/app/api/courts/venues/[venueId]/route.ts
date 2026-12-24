import { NextResponse } from "next/server";
import { revalidateCourts } from "@/lib/courts/revalidate";
import { describeVenueChange, validateCommunityEdit } from "@/lib/courts/wiki";
import { updateVenue } from "@/lib/courts/write";
import { getCourtsCaller, readBody } from "../../_lib/user";
import { guardCommunityWrite, lockedResponse, lockedVenue, notifyEdit } from "../../_lib/wiki";

type Ctx = { params: Promise<{ venueId: string }> };

// Edit a club (wiki): any signed-in user, unless an admin verified it.
// Body: { form: only the changed community fields, elapsed_ms, website }.
export async function PATCH(request: Request, { params }: Ctx) {
  const c = await getCourtsCaller(request);
  if (!c.ok) return c.response;
  const caller = c.caller;
  const { venueId } = await params;
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const v = validateCommunityEdit(body.form);
  if (!v.ok) return NextResponse.json({ error: "Please check the highlighted fields.", errors: v.errors }, { status: 400 });
  if (Object.keys(v.value).length === 0) return NextResponse.json({ ok: true, changed: 0 });

  const venue = await lockedVenue(caller.db, venueId);
  if (!venue.found) return NextResponse.json({ error: "That club wasn't found." }, { status: 404 });
  if (venue.locked) return lockedResponse();

  const blocked = await guardCommunityWrite(caller, body);
  if (blocked) return blocked;

  const res = await updateVenue(caller.db, venueId, v.value, { userId: caller.user.id, isAdmin: false, via: "community edit" });
  if (!res.ok) {
    console.error("[courts] community edit:", res.error);
    return NextResponse.json({ error: res.status === 404 ? "That club wasn't found." : "Couldn't save. Please try again." }, { status: res.status });
  }
  if (res.changed === 0) return NextResponse.json({ ok: true, changed: 0 });

  revalidateCourts(venueId, venue.parentId);
  await notifyEdit(caller, {
    revisionId: res.revisionId, kind: "edit", venueId,
    venueName: typeof res.after.name === "string" ? res.after.name : venue.name,
    changes: describeVenueChange(res.before, res.after),
  });
  return NextResponse.json({ ok: true, changed: res.changed });
}
