import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { loadAssessment, loadSubjects, parseAssessmentId } from "@/app/api/assessments/_lib/assessments";
import { inviteRaters } from "@/app/api/assessments/_lib/invite";

/** POST /api/admin/assessments/[id]/raters — body { player_id }. Adds a rater and emails them. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const id = parseAssessmentId((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  let body: { player_id?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const playerId = Number(body.player_id);
  if (!Number.isInteger(playerId) || playerId <= 0) {
    return NextResponse.json({ error: "Pick a player." }, { status: 400 });
  }

  const assessment = await loadAssessment(supabase, id);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (assessment.status !== "pending") return NextResponse.json({ error: "This is already closed." }, { status: 409 });
  if (assessment.kind === "recalibration" && assessment.player_id === playerId) {
    return NextResponse.json({ error: "A player can't rate themselves." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("assessment_raters")
    .insert({ assessment_id: id, rater_player_id: playerId, invited: true, added_by: auth.userId })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "They're already a rater." }, { status: 409 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const subject = (await loadSubjects(supabase, [assessment])).get(id);
  if (subject) await inviteRaters(supabase, assessment, subject, [playerId]);

  return NextResponse.json({ rater: data }, { status: 201 });
}
