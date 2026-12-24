import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { mapPlayerCardRow, type PlayerCardRow } from "@/lib/playerCardStats";
import { homeCourt, shapeShareCard, type ShareCard, type VenueRef } from "./playerCard";

export const PLAYER_CARD_CACHE_TAG = "player-share-card";

// The anon client on purpose: it can read only public columns, so the card
// can never carry a real name, photo or contact detail.
function anonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env vars are not set");
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Venue ids of the player's completed matches (one entry per match). */
async function completedMatchVenues(sb: ReturnType<typeof anonClient>, playerId: number): Promise<Array<string | null>> {
  const { data: teams, error } = await sb
    .from("match_teams")
    .select("match_id")
    .or(`player_1_id.eq.${playerId},player_2_id.eq.${playerId}`)
    .range(0, 4999);
  if (error) throw new Error(error.message);
  const ids = [...new Set((teams ?? []).map((t) => Number(t.match_id)))];
  const venues: Array<string | null> = [];
  // Chunked so the `in` list stays well inside URL limits.
  for (let i = 0; i < ids.length; i += 300) {
    const { data, error: mErr } = await sb
      .from("matches")
      .select("venue_id")
      .in("match_id", ids.slice(i, i + 300))
      .eq("status", "completed");
    if (mErr) throw new Error(mErr.message);
    for (const m of data ?? []) venues.push((m.venue_id as string | null) ?? null);
  }
  return venues;
}

async function fetchShareCard(playerId: number): Promise<ShareCard | null> {
  const sb = anonClient();
  const [playerRes, cardsRes, venueRes, matchVenues] = await Promise.all([
    sb.from("players").select("player_id,nickname").eq("player_id", playerId).maybeSingle(),
    sb.rpc("get_player_cards"),
    sb.from("venues").select("venue_id,name,parent_venue_id").range(0, 4999),
    completedMatchVenues(sb, playerId),
  ]);
  if (playerRes.error) throw new Error(playerRes.error.message);
  if (!playerRes.data) return null;

  const row = Array.isArray(cardsRes.data)
    ? (cardsRes.data as PlayerCardRow[]).find((r) => Number(r.player_id) === playerId)
    : undefined;
  const stats = row ? mapPlayerCardRow(row) : null;

  let partnerNickname: string | null = null;
  if (stats?.topPartnerId) {
    const { data } = await sb.from("players").select("nickname").eq("player_id", Number(stats.topPartnerId)).maybeSingle();
    partnerNickname = (data?.nickname as string | null) ?? null;
  }

  return shapeShareCard({
    playerId: String(playerId),
    nickname: (playerRes.data.nickname as string | null) ?? null,
    stats,
    partnerNickname,
    homeCourt: venueRes.error ? null : homeCourt(matchVenues, (venueRes.data ?? []) as VenueRef[]),
  });
}

const getCached = unstable_cache(fetchShareCard, ["player-share-card-v1"], {
  revalidate: 3600,
  tags: [PLAYER_CARD_CACHE_TAG],
});

/** The public share card for a player, or null when there is no such player. */
export async function getShareCard(playerId: string): Promise<ShareCard | null> {
  const id = Number(playerId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getCached(id);
}
