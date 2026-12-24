import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { SUGGESTABLE_FIELDS, validateVenueForm } from "@/lib/courts/inputs";
import { bad, dbError, readJson, revalidateCourts } from "../../_lib";

type Ctx = { params: Promise<{ id: string }> };

// Review a suggestion. Body: { action: "approve" | "reject" | "reopen", fields?: string[] }.
// Approving a structured suggestion applies its proposed values (all, or only `fields`) to the venue.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return bad("Bad id.");
  const body = await readJson(request);
  const action = body?.action;
  if (action !== "approve" && action !== "reject" && action !== "reopen") return bad("Unknown action.");

  const db = auth.supabase;
  const { data: sub, error } = await db
    .from("venue_submissions")
    .select("id,venue_id,proposed,review_status")
    .eq("id", id)
    .maybeSingle();
  if (error) return dbError("read submission", error);
  if (!sub) return bad("Suggestion not found.", undefined, 404);

  let applied = 0;
  if (action === "approve" && sub.venue_id && sub.proposed && typeof sub.proposed === "object") {
    const wanted = Array.isArray(body?.fields) ? new Set(body.fields as string[]) : null;
    const form = Object.fromEntries(
      Object.entries(sub.proposed as Record<string, unknown>).filter(
        ([k]) => (SUGGESTABLE_FIELDS as readonly string[]).includes(k) && (!wanted || wanted.has(k)),
      ),
    );
    const v = validateVenueForm(form);
    if (!v.ok) return bad("The suggested values are no longer valid.", { errors: v.errors });
    if (Object.keys(v.value).length > 0) {
      const { error: updateError } = await db.from("venues").update(v.value).eq("venue_id", sub.venue_id);
      if (updateError) return dbError("apply suggestion", updateError);
      applied = Object.keys(form).length;
    }
  }

  const status = action === "approve" ? "Approved" : action === "reject" ? "Rejected" : "New";
  const { error: statusError } = await db
    .from("venue_submissions")
    .update({ review_status: status, reviewed_at: action === "reopen" ? null : new Date().toISOString() })
    .eq("id", id);
  if (statusError) return dbError("set status", statusError);

  if (applied) revalidateCourts(sub.venue_id);
  return NextResponse.json({ ok: true, applied });
}
