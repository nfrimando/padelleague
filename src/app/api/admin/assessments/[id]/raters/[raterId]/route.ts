import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { loadAssessment, parseAssessmentId, refreshAverage } from "@/app/api/assessments/_lib/assessments";
import { parseRating } from "@/lib/assessment/resolve";

type Ctx = { params: Promise<{ id: string; raterId: string }> };

async function resolveTarget(request: Request, ctx: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return { response: auth.response } as const;
  const { id: rawId, raterId: rawRater } = await ctx.params;
  const id = parseAssessmentId(rawId);
  const raterId = parseAssessmentId(rawRater);
  if (!id || !raterId) return { response: NextResponse.json({ error: "Invalid id." }, { status: 400 }) } as const;
  const assessment = await loadAssessment(auth.supabase, id);
  if (!assessment) return { response: NextResponse.json({ error: "Not found." }, { status: 404 }) } as const;
  if (assessment.status !== "pending") {
    return { response: NextResponse.json({ error: "This is already closed." }, { status: 409 }) } as const;
  }
  return { auth, id, raterId } as const;
}

/**
 * PATCH /api/admin/assessments/[id]/raters/[raterId] — body { rating: number | null }.
 * Records a rating on a rater's behalf (e.g. they told the admin in person), or clears it.
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const target = await resolveTarget(request, ctx);
  if ("response" in target) return target.response;
  const { auth, id, raterId } = target;

  let body: { rating?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const clearing = body.rating === null;
  const rating = parseRating(body.rating);
  if (!clearing && rating === null) {
    return NextResponse.json({ error: "Enter a rating between 0 and 10." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data, error } = await auth.supabase
    .from("assessment_raters")
    .update({ rating, submitted_at: clearing ? null : now, updated_at: now })
    .eq("id", raterId)
    .eq("assessment_id", id)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Rater not found." }, { status: 404 });

  const average = await refreshAverage(auth.supabase, id);
  return NextResponse.json({ ok: true, average });
}

/** DELETE /api/admin/assessments/[id]/raters/[raterId] — removes a rater and their rating. */
export async function DELETE(request: Request, ctx: Ctx) {
  const target = await resolveTarget(request, ctx);
  if ("response" in target) return target.response;
  const { auth, id, raterId } = target;

  const { error } = await auth.supabase.from("assessment_raters").delete().eq("id", raterId).eq("assessment_id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const average = await refreshAverage(auth.supabase, id);
  return NextResponse.json({ ok: true, average });
}
