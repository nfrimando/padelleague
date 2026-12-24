import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { loadSubjects, type AssessmentRow } from "@/app/api/assessments/_lib/assessments";

/**
 * GET /api/assessments — the signed-in member's open rating requests: pending assessments
 * they've been asked to rate and haven't finished yet.
 */
export async function GET(request: Request) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const client = getServerServiceClient();
  const { data: rows, error } = await client
    .from("assessment_raters")
    .select("assessment_id, assessment:assessments!inner(id, kind, application_id, player_id, status, requested_at)")
    .eq("rater_player_id", auth.playerId)
    .is("submitted_at", null)
    .eq("assessment.status", "pending");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const assessments = (rows ?? [])
    .map((r) => r.assessment as unknown as Pick<AssessmentRow, "id" | "kind" | "application_id" | "player_id" | "requested_at">)
    .filter(Boolean);
  const subjects = await loadSubjects(client, assessments);

  return NextResponse.json({
    open: assessments
      .sort((a, b) => a.requested_at.localeCompare(b.requested_at))
      .map((a) => ({
        id: a.id,
        kind: a.kind,
        nickname: subjects.get(a.id)?.nickname ?? subjects.get(a.id)?.name ?? null,
      })),
  });
}
