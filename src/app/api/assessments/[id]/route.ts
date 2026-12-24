import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { loadAssessment, loadSubjects, parseAssessmentId } from "@/app/api/assessments/_lib/assessments";
import { toRespondentSurveySummary, type SurveyState } from "@/lib/assessment/survey";

/**
 * GET /api/assessments/[id] — the rater's view. Only raters on this assessment (and admins,
 * who get a pointer to Admin › Requests) may read it. Never returns any rating: not the
 * subject's, not the rater's own derived one.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const assessmentId = parseAssessmentId((await params).id);
  if (!assessmentId) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  const client = getServerServiceClient();
  const assessment = await loadAssessment(client, assessmentId);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const { data: mine } = await client
    .from("assessment_raters")
    .select("id, notes, survey_answers, submitted_at")
    .eq("assessment_id", assessmentId)
    .eq("rater_player_id", auth.playerId)
    .maybeSingle();

  if (!mine && !auth.isAdmin) {
    return NextResponse.json({ error: "You haven't been asked to rate this player." }, { status: 403 });
  }

  const subject = (await loadSubjects(client, [assessment])).get(assessment.id);
  const survey = (mine?.survey_answers as SurveyState | null) ?? null;

  return NextResponse.json({
    assessment: {
      id: assessment.id,
      kind: assessment.kind,
      status: assessment.status,
      requested_at: assessment.requested_at,
      player_id: assessment.kind === "recalibration" ? assessment.player_id : null,
    },
    subject: {
      name: subject?.name ?? null,
      nickname: subject?.nickname ?? null,
      image_link: subject?.image_link ?? null,
    },
    isAdmin: auth.isAdmin,
    me: mine
      ? {
          notes: (mine.notes as string | null) ?? null,
          submitted_at: (mine.submitted_at as string | null) ?? null,
          survey: survey ? toRespondentSurveySummary(survey) : null,
        }
      : null,
  });
}

/** PATCH /api/assessments/[id] — a rater edits their own notes while the assessment is open. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const assessmentId = parseAssessmentId((await params).id);
  if (!assessmentId) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  let body: { notes?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim().slice(0, 2000) : null;

  const client = getServerServiceClient();
  const assessment = await loadAssessment(client, assessmentId);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (assessment.status !== "pending") {
    return NextResponse.json({ error: "This is no longer open." }, { status: 409 });
  }

  const { data, error } = await client
    .from("assessment_raters")
    .update({ notes, updated_at: new Date().toISOString() })
    .eq("assessment_id", assessmentId)
    .eq("rater_player_id", auth.playerId)
    .select("id")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "You haven't been asked to rate this player." }, { status: 403 });
  return NextResponse.json({ ok: true, notes });
}
