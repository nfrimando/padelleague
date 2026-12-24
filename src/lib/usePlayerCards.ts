"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mapPlayerCardRow, type PlayerCardRow, type PlayerCardStats } from "@/lib/playerCardStats";

export type { PlayerCardStats };

export type PlayerCardsMap = Map<string, PlayerCardStats>;

// One small request (~8 KB gzipped for every player) per session: the stats
// change only when matches are recorded, so revisiting /players reuses it.
let cached: Promise<PlayerCardsMap> | null = null;

function loadPlayerCards(): Promise<PlayerCardsMap> {
  if (!cached) {
    cached = (async () => {
      const { data, error } = await supabase.rpc("get_player_cards");
      if (error || !Array.isArray(data)) throw error ?? new Error("No data");
      return new Map((data as PlayerCardRow[]).map((r) => [String(r.player_id), mapPlayerCardRow(r)]));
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
