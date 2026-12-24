import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { validateCourts } from "@/lib/courts/inputs";
import { logRevision, sameCourts, saveCourtList } from "@/lib/courts/write";
import { bad, readJson, revalidateCourts } from "../../../_lib";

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

  const res = await saveCourtList(auth.supabase, venueId, v.value, { keepNotes: false });
  if (!res.ok) return bad(res.error, undefined, res.status);
  if (!sameCourts(res.before, res.after)) {
    await logRevision(auth.supabase, { venueId, userId: auth.userId, isAdmin: true, kind: "courts", before: res.before, after: res.after });
  }

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, saved: res.saved, removed: res.removed });
}
