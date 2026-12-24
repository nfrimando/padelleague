import type { IndexedMatch, PlayerMatchIndex } from "@/lib/matchIndex";

export type VenueRecord = { venueId: string; matches: number; wins: number; losses: number; lastMatch: string | null };

/**
 * A player's completed-match record per venue, most played first. Matches with no
 * linked venue are skipped.
 */
export function playerVenueRecords(
  playerId: string,
  matches: IndexedMatch[],
  playerIndex: PlayerMatchIndex,
): VenueRecord[] {
  const mine = playerIndex.get(playerId);
  if (!mine) return [];
  const byVenue = new Map<string, VenueRecord>();
  for (const m of matches) {
    if (m.status !== "completed" || !m.venue_id || !mine.has(m.match_id)) continue;
    const team = mine.get(m.match_id);
    const r = byVenue.get(m.venue_id) ?? { venueId: m.venue_id, matches: 0, wins: 0, losses: 0, lastMatch: null };
    r.matches += 1;
    if (m.winner_team != null && team != null) {
      if (m.winner_team === team) r.wins += 1;
      else r.losses += 1;
    }
    if (m.date_local && (!r.lastMatch || m.date_local > r.lastMatch)) r.lastMatch = m.date_local;
    byVenue.set(m.venue_id, r);
  }
  return [...byVenue.values()].sort((a, b) => b.matches - a.matches || a.venueId.localeCompare(b.venueId));
}
