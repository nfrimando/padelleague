import { NextResponse } from "next/server";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { loadMatchTeams, loadPlayerInfos, type TeamRow } from "@/app/api/admin/matches/_lib/matchTeams";
import { loadOpenReport, type MatchReport } from "@/app/api/admin/matches/_lib/reports";
import type { SetScoreInput } from "@/app/api/admin/matches/_lib/matchInput";
import { normalizeRequiredPositiveInteger } from "@/app/api/admin/_lib/auth";
import { notifyMatchReport, type MatchReportEmailKind } from "@/lib/email/notifications/matchResultReported";
import { teamOfPlayer, type Lineup } from "@/lib/memberMatch";

export type MemberMatchRow = {
  match_id: number;
  status: string;
  date_local: string | null;
  time_local: string | null;
  venue: string | null;
  type: string | null;
  event_id: number | null;
  created_by_player_id: number | null;
};

export type LoadedMatch = {
  match: MemberMatchRow;
  team1: TeamRow;
  team2: TeamRow;
  lineup: Lineup;
  report: MatchReport | null;
  /** The caller's team, or null when they don't play in it. */
  myTeam: 1 | 2 | null;
};

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

/** Loads a match with its teams and open report, for a member route. */
export async function loadMatchForMember(
  rawMatchId: string,
  playerId: number,
): Promise<{ ok: true; value: LoadedMatch } | { ok: false; response: NextResponse }> {
  const matchId = normalizeRequiredPositiveInteger(rawMatchId);
  if (matchId === null) return { ok: false, response: fail("Unknown match.", 400) };

  const db = getServerServiceClient();
  const { data: match, error } = await db
    .from("matches")
    .select("match_id,status,date_local,time_local,venue,type,event_id,created_by_player_id")
    .eq("match_id", matchId)
    .maybeSingle();
  if (error) return { ok: false, response: fail(error.message, 500) };
  if (!match) return { ok: false, response: fail("Match not found.", 404) };

  const teams = await loadMatchTeams(db, matchId);
  if (!teams.ok) return { ok: false, response: teams.response };
  const lineup: Lineup = {
    team1: [teams.team1.player_1_id, teams.team1.player_2_id],
    team2: [teams.team2.player_1_id, teams.team2.player_2_id],
  };

  return {
    ok: true,
    value: {
      match: match as MemberMatchRow,
      team1: teams.team1,
      team2: teams.team2,
      lineup,
      report: await loadOpenReport(matchId),
      myTeam: teamOfPlayer(lineup, playerId),
    },
  };
}

/** Emails one team about a posted, disputed or rejected score. Never throws. */
export async function emailReport(args: {
  kind: MatchReportEmailKind;
  match: MemberMatchRow;
  team1: TeamRow;
  team2: TeamRow;
  sets: SetScoreInput[];
  actorId: number | null;
  recipientTeam: 1 | 2;
  note?: string | null;
}) {
  const db = getServerServiceClient();
  const players = await loadPlayerInfos(db, args.team1, args.team2);
  if (!players) return null;
  const all = [...players.team1Players, ...players.team2Players];
  return notifyMatchReport({
    kind: args.kind,
    matchId: args.match.match_id,
    dateLocal: args.match.date_local,
    venue: args.match.venue,
    ...players,
    sets: args.sets,
    actor: all.find((p) => p.player_id === args.actorId) ?? null,
    recipientTeam: args.recipientTeam,
    note: args.note ?? null,
  }).catch((err) => {
    console.error(`[email] notifyMatchReport(${args.kind}) failed:`, err);
    return null;
  });
}

/**
 * Posts a score for the match from `playerId`'s team, replacing any open report (withdrawn).
 * Returns the new report id.
 */
export async function postReport(
  matchId: number,
  playerId: number,
  team: 1 | 2,
  sets: SetScoreInput[],
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const db = getServerServiceClient();
  const { error: withdrawError } = await db
    .from("match_reports")
    .update({ status: "withdrawn", reviewed_by_player_id: playerId, reviewed_at: new Date().toISOString() })
    .eq("match_id", matchId)
    .in("status", ["pending", "disputed"]);
  if (withdrawError) return { ok: false, error: withdrawError.message };

  const { data, error } = await db
    .from("match_reports")
    .insert({ match_id: matchId, sets, reported_by_player_id: playerId, reported_team: team })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Failed to save the score." };
  return { ok: true, id: data.id as number };
}
