"use client";

import { supabase } from "@/lib/supabase";
import { MIN_SEARCH_CHARS } from "./apply";

/** A league player as `search_league_players` returns them: nickname and "First L." only. */
export type LeaguePlayerHit = {
  player_id: number;
  nickname: string;
  short_name: string;
  /** No account linked yet: the organizers made the profile and nobody has claimed it. */
  claimable: boolean;
  has_account: boolean;
};

/** Search league players by real name or nickname (3+ characters; anyone can call it). */
export async function searchLeaguePlayers(q: string): Promise<LeaguePlayerHit[]> {
  if (q.trim().length < MIN_SEARCH_CHARS) return [];
  const { data, error } = await supabase.rpc("search_league_players", { q: q.trim() });
  if (error) {
    console.error("search_league_players failed:", error.message);
    return [];
  }
  return ((data ?? []) as LeaguePlayerHit[]).map((r) => ({ ...r, player_id: Number(r.player_id) }));
}

/** "Qoqo · Lance G.", or just one of them when they're the same. */
export function hitLabel(hit: Pick<LeaguePlayerHit, "nickname" | "short_name">): string {
  if (!hit.short_name || hit.short_name.toLowerCase() === hit.nickname.toLowerCase()) return hit.nickname;
  return `${hit.nickname} · ${hit.short_name}`;
}
