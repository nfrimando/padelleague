"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/** Per-player card stats from the `get_player_cards` RPC (no identity fields). */
export type PlayerCardStats = {
  playerId: string;
  matchesCompleted: number;
  wins: number;
  losses: number;
  firstMatchDate: string | null;
  lastMatchDate: string | null;
  /** Last 5 results, newest first: "W" | "L" | "-" (no winner recorded). */
  form: string;
  /** +n = n wins in a row, -n = n losses in a row. */
  streak: number;
  /** Last 12 ledger ratings, oldest → newest. */
  spark: number[];
  latestRating: number | null;
  rating30dDelta: number | null;
  topPartnerId: string | null;
  topPartnerMatches: number;
};

type Row = {
  player_id: number;
  matches_completed: number | null;
  wins: number | null;
  losses: number | null;
  first_match_date: string | null;
  last_match_date: string | null;
  form: string | null;
  streak: number | null;
  spark: Array<number | string> | null;
  latest_rating: number | string | null;
  rating_30d_delta: number | string | null;
  top_partner_id: number | null;
  top_partner_matches: number | null;
};

const toNum = (v: number | string | null | undefined): number | null => {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function mapRow(row: Row): PlayerCardStats {
  return {
    playerId: String(row.player_id),
    matchesCompleted: row.matches_completed ?? 0,
    wins: row.wins ?? 0,
    losses: row.losses ?? 0,
    firstMatchDate: row.first_match_date ?? null,
    lastMatchDate: row.last_match_date ?? null,
    form: row.form ?? "",
    streak: row.streak ?? 0,
    spark: (row.spark ?? [])
      .map((v) => toNum(v))
      .filter((v): v is number => v !== null),
    latestRating: toNum(row.latest_rating),
    rating30dDelta: toNum(row.rating_30d_delta),
    topPartnerId: row.top_partner_id != null ? String(row.top_partner_id) : null,
    topPartnerMatches: row.top_partner_matches ?? 0,
  };
}

export type PlayerCardsMap = Map<string, PlayerCardStats>;

// One small request (~8 KB gzipped for every player) per session: the stats
// change only when matches are recorded, so revisiting /players reuses it.
let cached: Promise<PlayerCardsMap> | null = null;

function loadPlayerCards(): Promise<PlayerCardsMap> {
  if (!cached) {
    cached = (async () => {
      const { data, error } = await supabase.rpc("get_player_cards");
      if (error || !Array.isArray(data)) throw error ?? new Error("No data");
      return new Map((data as Row[]).map((r) => [String(r.player_id), mapRow(r)]));
    })().catch((err) => {
      cached = null; // let the next visit retry
      console.error("[usePlayerCards]", err);
      return new Map();
    });
  }
  return cached;
}

/** Drops the cached cards so the next mount refetches (after an admin write). */
export function invalidatePlayerCards() {
  cached = null;
}

/** Card stats for every player, keyed by player_id. */
export function usePlayerCards(): { cards: PlayerCardsMap; loading: boolean } {
  const [state, setState] = useState<{ cards: PlayerCardsMap; loading: boolean }>(
    { cards: new Map(), loading: true },
  );

  useEffect(() => {
    let active = true;
    loadPlayerCards().then((cards) => {
      if (active) setState({ cards, loading: false });
    });
    return () => {
      active = false;
    };
  }, []);

  return state;
}
