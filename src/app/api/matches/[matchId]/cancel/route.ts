import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { sendMatchUpdatedEmail } from "@/app/api/admin/matches/_lib/recordResult";
import { closeOpenReport } from "@/app/api/admin/matches/_lib/reports";
import { fail, loadMatchForMember } from "../../_lib/memberMatch";

/**
 * POST /api/matches/[matchId]/cancel — the member who created a match cancels it while it has no
 * result. Its open score report is withdrawn and the players are emailed. Admins can do more.
 */
export async function POST(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const loaded = await loadMatchForMember((await params).matchId, auth.playerId);
  if (!loaded.ok) return loaded.response;
  const { match, team1, team2 } = loaded.value;

  if (match.created_by_player_id !== auth.playerId) {
    return fail("Only the member who added this match can cancel it. Ask an organizer.", 403);
  }
  if (match.status !== "scheduled") return fail("Only a match without a result can be cancelled.", 409);

  const db = getServerServiceClient();
  const { data, error } = await db
    .from("matches")
    .update({ status: "cancelled", winner_team: null })
    .eq("match_id", match.match_id)
    .eq("status", "scheduled")
    .select("match_id")
    .maybeSingle();
  if (error) return fail(error.message, 500);
  if (!data) return fail("This match changed meanwhile. Refresh and try again.", 409);

  await closeOpenReport(match.match_id, "withdrawn", { playerId: auth.playerId });
  await sendMatchUpdatedEmail(db, {
    matchId: match.match_id,
    team1,
    team2,
    meta: {
      event_id: match.event_id,
      date_local: match.date_local,
      time_local: match.time_local,
      venue: match.venue,
      type: match.type,
    },
  });
  return NextResponse.json({ matchId: match.match_id, message: "Match cancelled. The players were emailed." });
}
