import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { getAuthorizedPlayer } from "@/app/api/assessments/_lib/auth";
import { loadEventName, loadMatchTeams, loadPlayerInfos } from "@/app/api/admin/matches/_lib/matchTeams";
import { loadOpenReports } from "@/app/api/admin/matches/_lib/reports";
import { notifyMatchScheduled } from "@/lib/email/notifications/matchScheduled";
import { todayLocal } from "@/components/admin/matches/matchForm";
import { displayStatus } from "@/app/events/eventDisplay";
import { teamOfPlayer, validateMemberMatch } from "@/lib/memberMatch";
import { emailReport, fail, postReport, readJson } from "./_lib/memberMatch";

/**
 * POST /api/matches — a member creates a match they play in. Without `sets` it is scheduled
 * (players emailed); with `sets` it was already played, and the score is posted for the other
 * team to confirm. The match stays `scheduled` until then: nothing is rated yet.
 */
export async function POST(request: Request) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;

  const today = todayLocal();
  const validation = validateMemberMatch(await readJson(request), { callerId: auth.playerId, today });
  if (!validation.ok) {
    return NextResponse.json({ error: validation.errors[0], details: validation.errors }, { status: 400 });
  }
  const input = validation.value;
  const db = getServerServiceClient();

  const ids = [...input.lineup.team1, ...input.lineup.team2];
  const { data: players, error: playersError } = await db.from("players").select("player_id").in("player_id", ids);
  if (playersError) return fail(playersError.message, 500);
  if ((players ?? []).length !== 4) return fail("One or more players don't exist.", 400);

  let eventName: string | null = null;
  if (input.eventId !== null) {
    const { data: event } = await db
      .from("events")
      .select("event_id,name,status,start_date,end_date")
      .eq("event_id", input.eventId)
      .maybeSingle();
    if (!event || displayStatus(event, today) !== "live") {
      return fail("Matches can only be added to an event that is running now.", 400);
    }
    eventName = (event.name as string | null) ?? null;
  }

  const { data: created, error: createError } = await db
    .from("matches")
    .insert({
      event_id: input.eventId,
      date_local: input.dateLocal,
      time_local: input.timeLocal,
      venue: input.venue,
      type: input.eventId !== null ? input.type : "duel",
      status: "scheduled",
      winner_team: null,
      created_by_player_id: auth.playerId,
    })
    .select("match_id,status,date_local,time_local,venue,type,event_id,created_by_player_id")
    .single();
  if (createError || !created) return fail(createError?.message ?? "Failed to create the match.", 500);
  const matchId = created.match_id as number;

  const { error: teamsError } = await db.from("match_teams").insert([
    { match_id: matchId, team_number: 1, player_1_id: input.lineup.team1[0], player_2_id: input.lineup.team1[1], sets_won: null },
    { match_id: matchId, team_number: 2, player_1_id: input.lineup.team2[0], player_2_id: input.lineup.team2[1], sets_won: null },
  ]);
  if (teamsError) {
    await db.from("matches").delete().eq("match_id", matchId);
    return fail(teamsError.message || "Failed to save the teams.", 500);
  }

  const teams = await loadMatchTeams(db, matchId);
  if (!teams.ok) return teams.response;

  if (input.sets) {
    const myTeam = teamOfPlayer(input.lineup, auth.playerId) as 1 | 2;
    const posted = await postReport(matchId, auth.playerId, myTeam, input.sets);
    if (!posted.ok) {
      return NextResponse.json(
        { matchId, error: `Match added, but the score failed to save: ${posted.error}` },
        { status: 500 },
      );
    }
    await emailReport({
      kind: "reported",
      match: created,
      team1: teams.team1,
      team2: teams.team2,
      sets: input.sets,
      actorId: auth.playerId,
      recipientTeam: myTeam === 1 ? 2 : 1,
    });
    return NextResponse.json(
      { matchId, message: "Match added. Your opponents confirm the score before it counts." },
      { status: 201 },
    );
  }

  const infos = await loadPlayerInfos(db, teams.team1, teams.team2);
  if (infos) {
    await notifyMatchScheduled({
      matchId,
      dateLocal: input.dateLocal,
      timeLocal: input.timeLocal,
      venue: input.venue,
      matchType: created.type as string | null,
      eventName: eventName ?? (await loadEventName(db, input.eventId)),
      ...infos,
    }).catch((err) => console.error("[email] notifyMatchScheduled failed:", err));
  }
  return NextResponse.json({ matchId, message: "Match scheduled. The players were emailed." }, { status: 201 });
}

/**
 * GET /api/matches — the caller's scheduled matches (upcoming and awaiting a result), each with
 * its open score report, for the dashboard's to-dos.
 */
export async function GET(request: Request) {
  const auth = await getAuthorizedPlayer(request);
  if (!auth.ok) return auth.response;
  const db = getServerServiceClient();
  const me = auth.playerId;

  const { data: myTeams, error: teamsError } = await db
    .from("match_teams")
    .select("match_id")
    .or(`player_1_id.eq.${me},player_2_id.eq.${me}`);
  if (teamsError) return fail(teamsError.message, 500);
  const myMatchIds = [...new Set((myTeams ?? []).map((t) => t.match_id as number))];
  if (myMatchIds.length === 0) return NextResponse.json({ matches: [] });

  const { data: matches, error } = await db
    .from("matches")
    .select("match_id,date_local,time_local,venue,type,event_id,created_by_player_id")
    .in("match_id", myMatchIds)
    .eq("status", "scheduled")
    .order("date_local", { ascending: true });
  if (error) return fail(error.message, 500);
  const ids = (matches ?? []).map((m) => m.match_id as number);
  if (ids.length === 0) return NextResponse.json({ matches: [] });

  const [{ data: teamRows }, reports] = await Promise.all([
    db.from("match_teams").select("match_id,team_number,player_1_id,player_2_id").in("match_id", ids),
    loadOpenReports(ids),
  ]);

  const out = (matches ?? []).map((m) => {
    const rows = (teamRows ?? []).filter((t) => t.match_id === m.match_id);
    const pair = (n: number) => {
      const t = rows.find((r) => r.team_number === n);
      return [t?.player_1_id ?? null, t?.player_2_id ?? null] as [number | null, number | null];
    };
    const team1 = pair(1);
    const team2 = pair(2);
    const report = reports.get(m.match_id as number) ?? null;
    return {
      matchId: m.match_id,
      dateLocal: m.date_local,
      timeLocal: m.time_local,
      venue: m.venue,
      type: m.type,
      eventId: m.event_id,
      team1,
      team2,
      myTeam: team1.includes(me) ? 1 : 2,
      createdByMe: m.created_by_player_id === me,
      report: report && {
        sets: report.sets,
        reportedTeam: report.reported_team,
        status: report.status,
        note: report.dispute_note,
        byMe: report.reported_by_player_id === me,
      },
    };
  });
  return NextResponse.json({ matches: out });
}
