import { NextResponse } from "next/server";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { todayLocal } from "@/components/admin/matches/matchForm";
import { validateReportedSets } from "@/lib/memberMatch";
import { emailReport, fail, loadMatchForMember, postReport, readJson } from "../../_lib/memberMatch";

/**
 * POST /api/matches/[matchId]/report — any of the four players posts (or re-posts) the score of a
 * played, still-scheduled match. It replaces an open report; the other team confirms it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const loaded = await loadMatchForMember((await params).matchId, auth.playerId);
  if (!loaded.ok) return loaded.response;
  const { match, team1, team2, myTeam } = loaded.value;

  if (myTeam === null) return fail("Only the players in this match can post its score.", 403);
  if (match.status !== "scheduled") return fail("This match already has a result.", 409);
  if (match.date_local && match.date_local > todayLocal()) {
    return fail("You can post a score once the match is played.", 400);
  }

  const parsed = validateReportedSets(await readJson(request));
  if (!parsed.ok) return NextResponse.json({ error: parsed.errors[0], details: parsed.errors }, { status: 400 });

  const posted = await postReport(match.match_id, auth.playerId, myTeam, parsed.sets);
  if (!posted.ok) return fail(posted.error, 500);

  await emailReport({
    kind: "reported",
    match,
    team1,
    team2,
    sets: parsed.sets,
    actorId: auth.playerId,
    recipientTeam: myTeam === 1 ? 2 : 1,
  });
  return NextResponse.json({ matchId: match.match_id, message: "Score posted. Your opponents confirm it." });
}
