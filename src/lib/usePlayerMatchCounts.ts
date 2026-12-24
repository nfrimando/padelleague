"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchLatestRatingsByPlayerIds } from "@/lib/ratingLedger";

type UsePlayerMatchCountsResult = {
  matchCountCompleted: Record<string, number>;
  latestMatchDates: Record<string, string | null>;
  latestRatings: Record<string, number | null>;
  loading: boolean;
};

type PlayerSummaryRow = {
  player_id: number | string;
  match_count_all: number | string | null;
  match_count_scheduled: number | string | null;
  match_count_completed: number | string | null;
  match_count_cancelled: number | string | null;
  match_count_forfeit: number | string | null;
  latest_match_date: string | null;
  latest_rating: number | string | null;
  latest_rating_formula: string | null;
};

type CountsResult = {
  key: string;
  matchCountCompleted: Record<string, number>;
  latestMatchDates: Record<string, string | null>;
  latestRatings: Record<string, number | null>;
};

const EMPTY: Omit<CountsResult, "key"> = {
  matchCountCompleted: {},
  latestMatchDates: {},
  latestRatings: {},
};

export function usePlayerMatchCounts(
  playerIds: Array<number | string>,
): UsePlayerMatchCountsResult {
  // Use a primitive string key so the effect stays stable when the same IDs
  // arrive with a new array reference (e.g. on every search-box keystroke).
  const stableKey = playerIds.map(String).filter(Boolean).sort().join(",");
  const numericIds = useMemo(
    () =>
      (stableKey ? Array.from(new Set(stableKey.split(","))) : [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0),
    [stableKey],
  );
  // Results are kept with the key they were fetched for, so loading is derived
  // (no setState inside the effect) and stale results are never shown.
  const [result, setResult] = useState<CountsResult | null>(null);

  useEffect(() => {
    if (numericIds.length === 0) return;
    let isCancelled = false;

    (async () => {
      const ids = numericIds.map(String);
      const counts: Record<string, number> = {};
      const latestDates: Record<string, string | null> = {};
      const latestRatingValues: Record<string, number | null> = {};
      ids.forEach((id) => {
        counts[id] = 0;
        latestDates[id] = null;
      });

      // Match counts/dates come from the summary RPC; latest rating always comes from the
      // player_rating_events ledger so it reflects non-match rating events (e.g. recalibration) too.
      const [{ data, error }, latestRatingByPlayer] = await Promise.all([
        supabase.rpc("get_player_summary", { p_ids: numericIds }),
        fetchLatestRatingsByPlayerIds(supabase, numericIds),
      ]);
      if (isCancelled) return;

      if (!error) {
        ((data || []) as PlayerSummaryRow[]).forEach((row) => {
          const playerId = String(row.player_id);
          if (!(playerId in counts)) return;
          const matchCount = Number(row.match_count_completed);
          counts[playerId] = Number.isFinite(matchCount) ? matchCount : 0;
          latestDates[playerId] = row.latest_match_date || null;
        });
      }
      ids.forEach((id) => {
        latestRatingValues[id] = latestRatingByPlayer.get(id) ?? null;
      });

      setResult({
        key: stableKey,
        matchCountCompleted: counts,
        latestMatchDates: latestDates,
        latestRatings: latestRatingValues,
      });
    })();

    return () => {
      isCancelled = true;
    };
  }, [numericIds, stableKey]);

  if (numericIds.length === 0) return { ...EMPTY, loading: false };
  if (result?.key !== stableKey) return { ...EMPTY, loading: true };
  return {
    matchCountCompleted: result.matchCountCompleted,
    latestMatchDates: result.latestMatchDates,
    latestRatings: result.latestRatings,
    loading: false,
  };
}
