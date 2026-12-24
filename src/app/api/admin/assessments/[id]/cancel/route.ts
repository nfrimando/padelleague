import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { loadAssessment, loadSubjects, parseAssessmentId } from "@/app/api/assessments/_lib/assessments";
import { notifyRecalibrationResolved } from "@/lib/email/notifications/recalibrationResolved";

/**
 * POST /api/admin/assessments/[id]/cancel — body { admin_notes? }.
 * Declines an application (status `cancelled`) or cancels a recalibration (no ledger row, and
 * it doesn't count toward the player's cooldown).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const id = parseAssessmentId((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  let body: { admin_notes?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const adminNotes =
    typeof body.admin_notes === "string" && body.admin_notes.trim() ? body.admin_notes.trim().slice(0, 2000) : null;

  const assessment = await loadAssessment(supabase, id);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (assessment.status !== "pending") {
    return NextResponse.json({ error: "This has already been resolved or cancelled." }, { status: 409 });
  }

  const now = new Date().toISOString();

  if (assessment.kind === "applicant") {
    const { error } = await supabase
      .from("signups_players")
      .update({ status: "cancelled", ...(adminNotes ? { notes: adminNotes } : {}) })
      .eq("id", assessment.application_id!)
      .eq("status", "registered");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { error } = await supabase
    .from("assessments")
    .update({
      status: "cancelled",
      admin_notes: adminNotes,
      resolved_at: now,
      resolved_by: auth.userId,
      updated_at: now,
    })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (assessment.kind === "recalibration") {
    const subject = (await loadSubjects(supabase, [assessment])).get(id);
    await notifyRecalibrationResolved({
      playerId: assessment.player_id!,
      playerName: subject?.name ?? null,
      playerNickname: subject?.nickname ?? null,
      outcome: "cancelled",
      oldRating: Number(assessment.rating_at_request ?? 0),
      newRating: null,
      respondentCount: 0,
    }).catch((err) => console.error("[email] notifyRecalibrationResolved failed:", err));
  }

  return NextResponse.json({ ok: true });
}
