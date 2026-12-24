import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { buildAnchorPool } from "@/app/api/assessments/_lib/pool";
import { loadAssessment, parseAssessmentId, refreshAverage } from "@/app/api/assessments/_lib/assessments";
import {
  MAX_QUESTIONS,
  SURVEY_CHOICES,
  choiceDirection,
  createSurveyState,
  deriveRating,
  pendingQuestion,
  poolBounds,
  questionToPublicAnchor,
  runningEstimate,
  selectNextAnchor,
  summarizeChoices,
  type AnchorPoolPlayer,
  type SurveyChoice,
  type SurveyQuestion,
  type SurveyState,
} from "@/lib/assessment/survey";

/**
 * POST /api/assessments/[id]/survey — drives the comparison survey for the calling rater.
 * The subject (applicant or player) is compared against other rated players. The server owns
 * all rating logic and never returns a rating to the client.
 *
 * Body:
 *   { action: "start" }                           — resume the pending question, or (re)start
 *   { action: "answer", anchorPlayerId, choice }  — answer the pending question and advance
 *
 * Returns { done: false, question, questionNumber, maxQuestions } while more comparisons are
 * needed, or { done: true, recap } once the rating has been derived and stored on the rater row.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const assessmentId = parseAssessmentId((await params).id);
  if (!assessmentId) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  let body: { action?: unknown; anchorPlayerId?: unknown; choice?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const action = body.action;
  if (action !== "start" && action !== "answer") {
    return NextResponse.json({ error: "action must be 'start' or 'answer'." }, { status: 400 });
  }

  const client = getServerServiceClient();
  const assessment = await loadAssessment(client, assessmentId);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (assessment.status !== "pending") {
    return NextResponse.json({ error: "This is no longer open for ratings." }, { status: 409 });
  }

  const { data: raterRow } = await client
    .from("assessment_raters")
    .select("id, survey_answers")
    .eq("assessment_id", assessmentId)
    .eq("rater_player_id", auth.playerId)
    .maybeSingle();
  if (!raterRow) {
    return NextResponse.json({ error: "You haven't been asked to rate this player." }, { status: 403 });
  }

  // Exclude the subject (a recalibration) or, for an applicant who isn't a player yet, the
  // rater themself, so nobody is compared against the person being rated or against themselves.
  const exclude = assessment.kind === "recalibration" ? Number(assessment.player_id) : auth.playerId;
  const pool = await buildAnchorPool(client, exclude);
  if (pool.length === 0) {
    return NextResponse.json(
      { error: "Not enough rated players are available to run a comparison survey yet." },
      { status: 409 },
    );
  }
  const { poolMin, poolMax } = poolBounds(pool);
  const prior = Number(assessment.rating_at_request);
  const seed = assessment.rating_at_request != null && Number.isFinite(prior) ? prior : poolMax / 2;

  let state = (raterRow.survey_answers as SurveyState | null) ?? null;
  const now = new Date().toISOString();

  const persist = (next: SurveyState) =>
    client.from("assessment_raters").update({ survey_answers: next, updated_at: now }).eq("id", raterRow.id);

  if (action === "start") {
    const resumable = state?.status === "in_progress" ? pendingQuestion(state) : null;
    if (state && resumable) return questionResponse(state, resumable);
    state = createSurveyState(now);
    const next = appendNextQuestion(state, pool, seed, now);
    if (!next) {
      return NextResponse.json(
        { error: "Not enough rated players are available to run a comparison survey yet." },
        { status: 409 },
      );
    }
    await persist(state);
    return questionResponse(state, next);
  }

  if (!state || state.status !== "in_progress") {
    return NextResponse.json({ error: "No survey in progress. Start it first." }, { status: 409 });
  }
  const pending = pendingQuestion(state);
  if (!pending) return NextResponse.json({ error: "No pending question to answer." }, { status: 409 });

  const choice = body.choice;
  if (typeof choice !== "string" || !SURVEY_CHOICES.includes(choice as SurveyChoice)) {
    return NextResponse.json({ error: "Invalid choice." }, { status: 400 });
  }
  if (Number(body.anchorPlayerId) !== pending.anchorPlayerId) {
    return NextResponse.json({ error: "This question is out of date. Reload and continue." }, { status: 409 });
  }

  pending.choice = choice as SurveyChoice;
  pending.impliedRating =
    choiceDirection(pending.choice) === null ? null : runningEstimate(state.questions, poolMin, poolMax);
  pending.answeredAt = now;

  const next = appendNextQuestion(state, pool, seed, now);
  if (next) {
    await persist(state);
    return questionResponse(state, next);
  }

  const result = deriveRating(state.questions, pool);
  if (!result) {
    await persist(state);
    return NextResponse.json(
      { error: "You didn't recognize enough of these players to give an assessment. Restart to try again." },
      { status: 409 },
    );
  }
  state.status = "complete";
  state.completedAt = now;
  state.derivedRating = result.derivedRating;
  state.confidence = result.confidence;
  await client
    .from("assessment_raters")
    .update({ survey_answers: state, rating: result.derivedRating, submitted_at: now, updated_at: now })
    .eq("id", raterRow.id);
  await refreshAverage(client, assessmentId);
  return NextResponse.json({ done: true, recap: summarizeChoices(state) });
}

/** Append the next pending question; null when the survey should end. */
function appendNextQuestion(
  state: SurveyState,
  pool: AnchorPoolPlayer[],
  seed: number,
  now: string,
): SurveyQuestion | null {
  const anchor = selectNextAnchor(pool, state.questions, seed);
  if (!anchor) return null;
  const question: SurveyQuestion = {
    order: state.questions.length + 1,
    anchorPlayerId: anchor.player_id,
    anchorPlayerName: anchor.name,
    anchorPlayerNickname: anchor.nickname,
    anchorPlayerImage: anchor.image_link,
    anchorRating: anchor.rating,
    choice: null,
    impliedRating: null,
    askedAt: now,
    answeredAt: null,
  };
  state.questions.push(question);
  return question;
}

function questionResponse(state: SurveyState, question: SurveyQuestion) {
  return NextResponse.json({
    done: false,
    question: { anchorPlayer: questionToPublicAnchor(question) },
    questionNumber: state.questions.length,
    maxQuestions: MAX_QUESTIONS,
  });
}
