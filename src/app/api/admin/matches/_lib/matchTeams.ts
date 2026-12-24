import { NextResponse } from "next/server";
import type { AdminSupabaseClient } from "@/app/api/admin/_lib/auth";

export type TeamRow = {
  uuid: string;
  team_number: number;
  player_1_id: number;
  player_2_id: number;
  sets_won: number | null;
};

export type PlayerInfo = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  email: string | null;
  is_notifications_subscribed: boolean | null;
};

export function teamPlayerIds(team1: TeamRow, team2: TeamRow): number[] {
  return [team1.player_1_id, team1.player_2_id, team2.player_1_id, team2.player_2_id];
}

/** Loads both teams of a match; fails unless there are two teams with four player ids. */
export async function loadMatchTeams(
  supabase: AdminSupabaseClient,
  matchId: number,
): Promise<{ ok: true; team1: TeamRow; team2: TeamRow } | { ok: false; response: NextResponse }> {
  const { data: teams, error } = await supabase
    .from("match_teams")
    .select("uuid,team_number,player_1_id,player_2_id,sets_won")
    .eq("match_id", matchId);

  if (error) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: error.message || "Failed to load match teams." },
        { status: 500 },
      ),
    };
  }

  const team1 = (teams ?? []).find((t) => t.team_number === 1);
  const team2 = (teams ?? []).find((t) => t.team_number === 2);
  const valid = (t: typeof team1): t is TeamRow =>
    !!t && typeof t.player_1_id === "number" && typeof t.player_2_id === "number";

  if (!valid(team1) || !valid(team2)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Match must have two teams with four valid player IDs." },
        { status: 400 },
      ),
    };
  }
  return { ok: true, team1, team2 };
}

/** Contact info for the 4 players, for notification emails. Null unless all 4 are found. */
export async function loadPlayerInfos(
  supabase: AdminSupabaseClient,
  team1: { player_1_id: number; player_2_id: number },
  team2: { player_1_id: number; player_2_id: number },
): Promise<{ team1Players: [PlayerInfo, PlayerInfo]; team2Players: [PlayerInfo, PlayerInfo] } | null> {
  const ids = [team1.player_1_id, team1.player_2_id, team2.player_1_id, team2.player_2_id];
  const { data } = await supabase
    .from("players")
    .select("player_id,name,nickname,email,is_notifications_subscribed")
    .in("player_id", ids);
  if (!data || data.length < 4) return null;

  const byId = new Map(data.map((p) => [p.player_id as number, p]));
  const info = (id: number): PlayerInfo => ({
    player_id: id,
    name: (byId.get(id)?.name as string | null) ?? null,
    nickname: (byId.get(id)?.nickname as string | null) ?? null,
    email: (byId.get(id)?.email as string | null) ?? null,
    is_notifications_subscribed:
      (byId.get(id)?.is_notifications_subscribed as boolean | null) ?? null,
  });
  return {
    team1Players: [info(team1.player_1_id), info(team1.player_2_id)],
    team2Players: [info(team2.player_1_id), info(team2.player_2_id)],
  };
}

export async function loadEventName(
  supabase: AdminSupabaseClient,
  eventId: number | null | undefined,
): Promise<string | null> {
  if (!eventId) return null;
  const { data } = await supabase.from("events").select("name").eq("event_id", eventId).maybeSingle();
  return (data?.name as string | null) ?? null;
}
