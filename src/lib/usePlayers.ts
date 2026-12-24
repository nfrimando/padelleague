"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Player } from "@/lib/types";
import { PUBLIC_PLAYER_COLUMNS, applyPlayerIdentity } from "@/lib/playerPrivacy";
import { loadPlayerDirectory } from "@/lib/usePlayerDirectory";

type UsePlayersOptions = {
  enabled?: boolean;
  orderByName?: boolean;
};

// Players with identity applied: members get real names/photos (via the
// directory), everyone else nicknames only. See src/lib/playerPrivacy.ts.

export function usePlayers(options: UsePlayersOptions = {}) {
  const { enabled = true, orderByName = false } = options;
  // Results keyed by the ordering they were loaded with; loading is derived from that,
  // so nothing is reset synchronously inside the effect.
  const [loaded, setLoaded] = useState<{ orderByName: boolean; players: Player[]; error: string | null } | null>(
    null,
  );

  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;

    async function fetchPlayers() {
      const [{ data, error: fetchError }, directory] = await Promise.all([
        supabase.from("players").select(PUBLIC_PLAYER_COLUMNS),
        loadPlayerDirectory(),
      ]);

      if (!isMounted) {
        return;
      }

      if (fetchError) {
        setLoaded({ orderByName, players: [], error: fetchError.message || "Failed to load players" });
      } else {
        const rows = ((data || []) as unknown as Player[]).map((p) =>
          applyPlayerIdentity(p, directory),
        );
        if (orderByName) {
          rows.sort((a, b) => a.name.localeCompare(b.name));
        }
        setLoaded({ orderByName, players: rows, error: null });
      }
    }

    void fetchPlayers();

    return () => {
      isMounted = false;
    };
  }, [enabled, orderByName]);

  const current = enabled && loaded?.orderByName === orderByName ? loaded : null;
  return {
    players: current?.players ?? NO_PLAYERS,
    loading: enabled && !current,
    error: current?.error ?? null,
  };
}

const NO_PLAYERS: Player[] = [];
