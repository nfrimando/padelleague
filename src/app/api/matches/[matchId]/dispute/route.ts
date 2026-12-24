import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { canReviewReport } from "@/lib/memberMatch";
import { emailReport, fail, loadMatchForMember, readJson } from "../../_lib/memberMatch";

const NOTE_MAX = 300;

/**
 * POST /api/matches/[matchId]/dispute — a player on the other team disputes the posted score, with
 * an optional note. Any of the four can then post the right score; admins see the dispute.
 */
export async function POST(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const loaded = await loadMatchForMember((await params).matchId, auth.playerId);
  if (!loaded.ok) return loaded.response;
  const { match, team1, team2, lineup, report } = loaded.value;

  if (match.status !== "scheduled") return fail("This match already has a result.", 409);
  if (!report || report.status !== "pending") return fail("There is no score waiting for confirmation.", 409);
  if (!canReviewReport(lineup, report.reported_team, auth.playerId)) {
    return fail("Only the other team can dispute this score.", 403);
  }

  const body = (await readJson(request)) as { note?: unknown };
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, NOTE_MAX) || null : null;

  const { data, error } = await getServerServiceClient()
    .from("match_reports")
    .update({
      status: "disputed",
      dispute_note: note,
      reviewed_by_player_id: auth.playerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", report.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) return fail(error.message, 500);
  if (!data) return fail("This score was already confirmed or changed.", 409);

  await emailReport({
    kind: "disputed",
    match,
    team1,
    team2,
    sets: report.sets,
    actorId: auth.playerId,
    recipientTeam: report.reported_team,
    note,
  });
  return NextResponse.json({ matchId: match.match_id, message: "Score disputed. Post the right score." });
}
