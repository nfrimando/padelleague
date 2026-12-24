import { NextResponse } from "next/server";
import { validateCourts } from "@/lib/courts/inputs";
import { revalidateCourts } from "@/lib/courts/revalidate";
import { COMMUNITY_LIMITS, describeCourts } from "@/lib/courts/wiki";
import { logRevision, sameCourts, saveCourtList } from "@/lib/courts/write";
import { getCourtsCaller, readBody } from "../../../_lib/user";
import { guardCommunityWrite, lockedResponse, lockedVenue, notifyEdit } from "../../../_lib/wiki";

type Ctx = { params: Promise<{ venueId: string }> };

// Replace a club's court list (wiki): any signed-in user, unless the club is verified.
// Body: { courts: CourtForm[], elapsed_ms, website }. Internal court notes are kept as they were.
export async function PUT(request: Request, { params }: Ctx) {
  const c = await getCourtsCaller(request);
  if (!c.ok) return c.response;
  const caller = c.caller;
  const { venueId } = await params;
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (Array.isArray(body.courts) && body.courts.length > COMMUNITY_LIMITS.maxCourts) {
    return NextResponse.json({ error: `At most ${COMMUNITY_LIMITS.maxCourts} courts.` }, { status: 400 });
  }

  const v = validateCourts(body.courts);
  if (!v.ok) return NextResponse.json({ error: "Please check the highlighted courts.", errors: v.errors }, { status: 400 });

  const venue = await lockedVenue(caller.db, venueId);
  if (!venue.found) return NextResponse.json({ error: "That club wasn't found." }, { status: 404 });
  if (venue.locked) return lockedResponse();

  const blocked = await guardCommunityWrite(caller, body);
  if (blocked) return blocked;

  const res = await saveCourtList(caller.db, venueId, v.value, { keepNotes: true });
  if (!res.ok) {
    console.error("[courts] community courts:", res.error);
    return NextResponse.json({ error: res.status === 400 ? res.error : "Couldn't save the courts. Please try again." }, { status: res.status });
  }
  if (sameCourts(res.before, res.after)) return NextResponse.json({ ok: true, saved: res.saved, removed: 0 });

  const revisionId = await logRevision(caller.db, { venueId, userId: caller.user.id, isAdmin: false, kind: "courts", before: res.before, after: res.after });
  revalidateCourts(venueId, venue.parentId);
  await notifyEdit(caller, {
    revisionId, kind: "courts", venueId, venueName: venue.name,
    changes: [["Courts", describeCourts(res.before), describeCourts(res.after)]],
  });
  return NextResponse.json({ ok: true, saved: res.saved, removed: res.removed });
}
