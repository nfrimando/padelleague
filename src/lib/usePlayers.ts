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
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(enabled !== false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setPlayers([]);
      setLoading(false);
      setError(null);
      return;
    }

    let isMounted = true;

    async function fetchPlayers() {
      setLoading(true);
      setError(null);

      const [{ data, error: fetchError }, directory] = await Promise.all([
        supabase.from("players").select(PUBLIC_PLAYER_COLUMNS),
        loadPlayerDirectory(),
      ]);

      if (!isMounted) {
        return;
      }

      if (fetchError) {
        setPlayers([]);
        setError(fetchError.message || "Failed to load players");
      } else {
        const rows = ((data || []) as unknown as Player[]).map((p) =>
          applyPlayerIdentity(p, directory),
        );
        if (orderByName) {
          rows.sort((a, b) => a.name.localeCompare(b.name));
        }
        setPlayers(rows);
      }

      setLoading(false);
    }

    fetchPlayers();

    return () => {
      isMounted = false;
    };
  }, [enabled, orderByName]);

  return {
    players,
    setPlayers,
    loading,
    error,
  };
}