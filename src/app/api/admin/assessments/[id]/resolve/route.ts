import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { loadAssessment, loadSubjects, parseAssessmentId } from "@/app/api/assessments/_lib/assessments";
import { approveApplicant } from "@/app/api/admin/assessments/_lib/approveApplicant";
import { parseRating, planResolution } from "@/lib/assessment/resolve";
import { fetchLatestRatingsByPlayerIds } from "@/lib/ratingLedger";
import { notifyRecalibrationResolved } from "@/lib/email/notifications/recalibrationResolved";
import { notifyMemberApproved } from "@/lib/email/notifications/memberApproved";

/**
 * POST /api/admin/assessments/[id]/resolve
 * Body: { decision?: "retained" | "updated", override?: number | null, admin_notes?: string }
 *
 * - applicant: approve at `override`, else the raters' average (3+ ratings). Creates the player
 *   (or links an existing one by email, keeping their rating).
 * - recalibration: "retained" keeps the rating; "updated" writes a `recalibration` ledger event
 *   at `override`, else the average.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const id = parseAssessmentId((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  let body: { decision?: unknown; override?: unknown; admin_notes?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const decision = body.decision === "retained" || body.decision === "updated" ? body.decision : undefined;
  const hasOverride = body.override !== undefined && body.override !== null && body.override !== "";
  const override = parseRating(body.override);
  if (hasOverride && override === null) {
    return NextResponse.json({ error: "Enter a rating between 0 and 10." }, { status: 400 });
  }
  const adminNotes =
    typeof body.admin_notes === "string" && body.admin_notes.trim() ? body.admin_notes.trim().slice(0, 2000) : null;

  const assessment = await loadAssessment(supabase, id);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (assessment.status !== "pending") {
    return NextResponse.json({ error: "This has already been resolved or cancelled." }, { status: 409 });
  }

  const { data: raterRows } = await supabase.from("assessment_raters").select("rating").eq("assessment_id", id);
  const plan = planResolution({
    kind: assessment.kind,
    ratings: (raterRows ?? []).map((r) => r.rating as number | null),
    decision,
    override,
  });
  if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 422 });

  const now = new Date().toISOString();
  let playerId = assessment.player_id;
  let linkedExisting = false;
  let welcome: { name: string; nickname: string; email: string } | null = null;
  let oldRating = assessment.rating_at_request == null ? null : Number(assessment.rating_at_request);

  if (assessment.kind === "applicant") {
    const result = await approveApplicant(supabase, assessment.application_id!, plan.rating!, adminNotes);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    playerId = result.playerId;
    linkedExisting = result.linkedExisting;
    // A brand-new player gets a welcome; someone linked to their existing player already has an account.
    if (!linkedExisting && result.applicant.email) welcome = { ...result.applicant, email: result.applicant.email };
  } else if (plan.outcome === "updated") {
    // Measure the change from the player's rating now, not at request time: matches may have
    // moved it since.
    const current = (await fetchLatestRatingsByPlayerIds(supabase, [assessment.player_id!])).get(
      String(assessment.player_id),
    );
    oldRating = current ?? oldRating;
    const { error: ledgerError } = await supabase.from("player_rating_events").insert({
      player_id: assessment.player_id,
      event_type: "recalibration",
      rating_before: oldRating,
      rating_after: plan.rating,
      rating_delta: oldRating == null ? null : plan.rating! - oldRating,
      source_type: "recalibration",
      source_id: String(assessment.id),
      occurred_at: now,
      metadata: {
        computed_average: plan.average,
        respondent_count: plan.count,
        overridden: override !== null,
        assessment_id: assessment.id,
      },
    });
    if (ledgerError) return NextResponse.json({ error: ledgerError.message }, { status: 500 });
  }

  const { error: updateError } = await supabase
    .from("assessments")
    .update({
      status: "resolved",
      outcome: plan.outcome,
      player_id: playerId,
      computed_average: plan.average,
      resolved_rating: linkedExisting ? null : plan.rating,
      admin_notes: adminNotes,
      resolved_at: now,
      resolved_by: auth.userId,
      updated_at: now,
    })
    .eq("id", id);
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

  if (welcome && playerId !== null) {
    await notifyMemberApproved({
      playerId,
      name: welcome.name,
      nickname: welcome.nickname,
      email: welcome.email,
      rating: plan.rating!,
    }).catch((err) => console.error("[email] notifyMemberApproved failed:", err));
  }

  if (assessment.kind === "recalibration") {
    const subject = (await loadSubjects(supabase, [assessment])).get(id);
    await notifyRecalibrationResolved({
      playerId: assessment.player_id!,
      playerName: subject?.name ?? null,
      playerNickname: subject?.nickname ?? null,
      outcome: plan.outcome as "retained" | "updated",
      oldRating: oldRating ?? 0,
      newRating: plan.outcome === "updated" ? plan.rating : null,
      respondentCount: plan.count,
    }).catch((err) => console.error("[email] notifyRecalibrationResolved failed:", err));
  }

  return NextResponse.json({
    ok: true,
    outcome: plan.outcome,
    rating: plan.rating,
    player_id: playerId,
    linked_existing: linkedExisting,
  });
}
