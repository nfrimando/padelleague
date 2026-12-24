import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { recordMatchResult } from "@/app/api/admin/matches/_lib/recordResult";
import { canReviewReport } from "@/lib/memberMatch";
import { fail, loadMatchForMember } from "../../_lib/memberMatch";

/**
 * POST /api/matches/[matchId]/confirm — a player on the other team confirms the posted score. The
 * result is recorded exactly like an admin's (sets, v3 ratings, ledger, emails, predictions).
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
    return fail("Only the other team can confirm this score.", 403);
  }

  // Claim the report first so two confirmations can't both record the result.
  const db = getServerServiceClient();
  const { data: claimed, error: claimError } = await db
    .from("match_reports")
    .update({
      status: "confirmed",
      reviewed_by_player_id: auth.playerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", report.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (claimError) return fail(claimError.message, 500);
  if (!claimed) return fail("This score was already confirmed or changed.", 409);

  const result = await recordMatchResult(db, {
    matchId: match.match_id,
    team1,
    team2,
    sets: report.sets,
    matchUpdates: {},
    meta: { date_local: match.date_local, time_local: match.time_local, venue: match.venue },
    reviewer: { playerId: auth.playerId },
  });
  if (!result.ok) {
    await db
      .from("match_reports")
      .update({ status: "pending", reviewed_by_player_id: null, reviewed_at: null })
      .eq("id", report.id);
  }
  return result;
}
