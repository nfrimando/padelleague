import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { loadAssessment, loadSubjects, parseAssessmentId } from "@/app/api/assessments/_lib/assessments";
import { rankSuggestedRaters } from "@/lib/assessment/suggest";
import type { TeamEntry } from "@/lib/matchIndex";

const TEAM_COLUMNS = "match_id, team_number, player_1_id, player_2_id";

/**
 * GET /api/admin/assessments/[id]/suggestions — who should rate this player: the members who
 * played most with or against them lately, minus the current raters. A recalibration uses its
 * player; an applicant only has matches when their email already belongs to a player.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const id = parseAssessmentId((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  const assessment = await loadAssessment(supabase, id);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (assessment.status !== "pending") return NextResponse.json({ suggestions: [] });

  let subjectId = assessment.kind === "recalibration" ? assessment.player_id : null;
  if (subjectId === null && assessment.kind === "applicant") {
    const email = (await loadSubjects(supabase, [assessment])).get(id)?.email;
    if (email) {
      const { data } = await supabase.from("players").select("player_id").eq("email", email).maybeSingle();
      subjectId = data?.player_id ? Number(data.player_id) : null;
    }
  }
  if (subjectId === null) return NextResponse.json({ suggestions: [] });

  const [{ data: mine, error: mineError }, { data: raterRows }] = await Promise.all([
    supabase
      .from("match_teams")
      .select("match_id")
      .or(`player_1_id.eq.${subjectId},player_2_id.eq.${subjectId}`),
    supabase.from("assessment_raters").select("rater_player_id").eq("assessment_id", id),
  ]);
  if (mineError) return NextResponse.json({ error: mineError.message }, { status: 500 });

  const matchIds = [...new Set((mine ?? []).map((r) => Number(r.match_id)))];
  if (matchIds.length === 0) return NextResponse.json({ suggestions: [] });

  const [{ data: teams, error: teamsError }, { data: matches, error: matchesError }] = await Promise.all([
    supabase.from("match_teams").select(TEAM_COLUMNS).in("match_id", matchIds),
    supabase.from("matches").select("match_id, date_local").in("match_id", matchIds),
  ]);
  if (teamsError || matchesError) {
    return NextResponse.json({ error: (teamsError ?? matchesError)?.message }, { status: 500 });
  }

  const dates = new Map<number, string | null>(
    (matches ?? []).map((m) => [Number(m.match_id), (m.date_local as string | null) ?? null]),
  );
  const ranked = rankSuggestedRaters(subjectId, (teams ?? []) as TeamEntry[], dates, {
    exclude: (raterRows ?? []).map((r) => Number(r.rater_player_id)),
  });
  if (ranked.length === 0) return NextResponse.json({ suggestions: [] });

  const { data: players } = await supabase
    .from("players")
    .select("player_id, name, nickname")
    .in(
      "player_id",
      ranked.map((r) => r.player_id),
    );
  const byId = new Map((players ?? []).map((p) => [Number(p.player_id), p]));

  return NextResponse.json({
    suggestions: ranked.map((r) => ({
      ...r,
      name: (byId.get(r.player_id)?.name as string | null) ?? null,
      nickname: (byId.get(r.player_id)?.nickname as string | null) ?? null,
    })),
  });
}
