import type { SupabaseClient } from "@supabase/supabase-js";

type LatestRatingRow = {
  player_id: number | string;
  rating_after: number | string | null;
};

// Canonical "current rating" lookup for a set of players: the most recent
// player_rating_events row per player (occurred_at desc, then created_at desc), via
// the `get_latest_ratings` RPC. Works with any Supabase client (anon or
// service-role). Use this
// instead of trusting a "latest_rating" field from an RPC, so every call site stays
// in sync with the ledger (including non-match events like recalibration).
export async function fetchLatestRatingsByPlayerIds(
  client: SupabaseClient,
  playerIds: Array<number | string>,
): Promise<Map<string, number | null>> {
  const result = new Map<string, number | null>();

  const numericIds = Array.from(
    new Set(
      playerIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );
  if (numericIds.length === 0) return result;

  // One row per player, computed in the DB: selecting every ledger row and
  // keeping the first per player silently truncated at the API's 1000-row cap.
  const { data, error } = await client.rpc("get_latest_ratings", {
    p_ids: numericIds,
  });

  if (error || !data) return result;

  for (const row of data as LatestRatingRow[]) {
    const playerId = String(row.player_id);
    if (result.has(playerId)) continue;
    const rating = row.rating_after == null ? null : Number(row.rating_after);
    result.set(playerId, Number.isFinite(rating as number) ? (rating as number) : null);
  }

  return result;
}
