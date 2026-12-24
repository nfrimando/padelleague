"use client";

import { useMemo } from "react";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import { useMatchIndex, usePlayerMatchIndex } from "@/lib/useMatchIndex";
import { playerVenueRecords, type VenueRecord } from "./passport";

/**
 * The signed-in member's record at each venue (from the cached match indexes).
 * Loads nothing for visitors and non-members. `clubOf` (site id → club id) counts sites under their club.
 */
export function usePlayerVenueRecords(clubOf?: Map<string, string>): { records: VenueRecord[]; playerId: string | null; loading: boolean } {
  const { player, isLinked, isLoading } = useCurrentPlayer();
  const playerId = isLinked && player ? String(player.player_id) : null;
  const { matches, loading: indexLoading } = useMatchIndex();
  const { playerIndex } = usePlayerMatchIndex(!!playerId);
  const records = useMemo(
    () => (playerId && playerIndex ? playerVenueRecords(playerId, matches, playerIndex, clubOf) : []),
    [playerId, playerIndex, matches, clubOf],
  );
  return { records, playerId, loading: isLoading || (!!playerId && (indexLoading || !playerIndex)) };
}
