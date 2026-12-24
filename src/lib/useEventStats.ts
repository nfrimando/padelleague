"use client";

import { useMemo } from "react";
import { useMatchIndex, usePlayerMatchIndex } from "@/lib/useMatchIndex";
import { buildMatchRosters, summarizeEvents } from "@/lib/eventStats";

/**
 * Per-event summaries (matches, players) plus the rosters for
 * standings, from the session-cached match and player indexes that /matches
 * also uses. `rostersLoading` stays true until player counts are known.
 */
export function useEventStats() {
  const { matches, loading, error } = useMatchIndex();
  const { playerIndex, loading: rostersLoading } = usePlayerMatchIndex(true);
  const rosters = useMemo(
    () => (playerIndex ? buildMatchRosters(playerIndex) : null),
    [playerIndex],
  );
  const summaries = useMemo(() => summarizeEvents(matches, rosters), [matches, rosters]);
  return { matches, summaries, rosters, loading, rostersLoading, error };
}
