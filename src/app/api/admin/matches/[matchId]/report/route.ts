import { NextResponse } from "next/server";
import { getAuthorizedAdminClient, isRecord, normalizeRequiredPositiveInteger } from "@/app/api/admin/_lib/auth";
import { loadMatchTeams } from "../../_lib/matchTeams";
import { closeOpenReport, loadOpenReport } from "../../_lib/reports";
import { emailReport } from "@/app/api/matches/_lib/memberMatch";

type Params = { params: Promise<{ matchId: string }> };

/** GET — the match's open member report (who posted, sets, dispute note) and who created it. */
export async function GET(request: Request, { params }: Params) {
  const matchId = normalizeRequiredPositiveInteger((await params).matchId);
  if (matchId === null) return NextResponse.json({ error: "Unknown match." }, { status: 400 });
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;

  const { data: match } = await auth.supabase
    .from("matches")
    .select("created_by_player_id")
    .eq("match_id", matchId)
    .maybeSingle();
  const report = await loadOpenReport(matchId);
  return NextResponse.json({
    createdByPlayerId: (match?.created_by_player_id as number | null) ?? null,
    report: report && {
      id: report.id,
      sets: report.sets,
      status: report.status,
      reportedTeam: report.reported_team,
      reportedByPlayerId: report.reported_by_player_id,
      note: report.dispute_note,
      createdAt: report.created_at,
    },
  });
}

/**
 * POST `{ action: "reject" }` — withdraws the open member report and emails the team that posted
 * it. To accept it instead, save the result (the update route confirms the report).
 */
export async function POST(request: Request, { params }: Params) {
  const matchId = normalizeRequiredPositiveInteger((await params).matchId);
  if (matchId === null) return NextResponse.json({ error: "Unknown match." }, { status: 400 });
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    // handled below
  }
  if (!isRecord(body) || body.action !== "reject") {
    return NextResponse.json({ error: 'action must be "reject".' }, { status: 400 });
  }
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;

  const report = await loadOpenReport(matchId);
  if (!report) return NextResponse.json({ error: "No open score report." }, { status: 404 });

  const { data: match } = await auth.supabase
    .from("matches")
    .select("match_id,status,date_local,time_local,venue,type,event_id,created_by_player_id")
    .eq("match_id", matchId)
    .maybeSingle();
  const teams = await loadMatchTeams(auth.supabase, matchId);
  await closeOpenReport(matchId, "withdrawn", { adminUserId: auth.userId });

  if (match && teams.ok) {
    await emailReport({
      kind: "rejected",
      match,
      team1: teams.team1,
      team2: teams.team2,
      sets: report.sets,
      actorId: null,
      recipientTeam: report.reported_team,
    });
  }
  return NextResponse.json({ matchId, message: "Score report rejected. The posting team was emailed." });
}
