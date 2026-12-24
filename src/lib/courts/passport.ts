import type { IndexedMatch, PlayerMatchIndex } from "@/lib/matchIndex";

export type VenueRecord = { venueId: string; matches: number; wins: number; losses: number; lastMatch: string | null };

/**
 * A player's completed-match record per venue, most played first. Matches with no
 * linked venue are skipped. Pass `clubOf` to count a club's sites under the club.
 */
export function playerVenueRecords(
  playerId: string,
  matches: IndexedMatch[],
  playerIndex: PlayerMatchIndex,
  clubOf?: Map<string, string>,
): VenueRecord[] {
  const mine = playerIndex.get(playerId);
  if (!mine) return [];
  const byVenue = new Map<string, VenueRecord>();
  for (const m of matches) {
    if (m.status !== "completed" || !m.venue_id || !mine.has(m.match_id)) continue;
    const team = mine.get(m.match_id);
    const venueId = clubOf?.get(m.venue_id) ?? m.venue_id;
    const r = byVenue.get(venueId) ?? { venueId, matches: 0, wins: 0, losses: 0, lastMatch: null };
    r.matches += 1;
    if (m.winner_team != null && team != null) {
      if (m.winner_team === team) r.wins += 1;
      else r.losses += 1;
    }
    if (m.date_local && (!r.lastMatch || m.date_local > r.lastMatch)) r.lastMatch = m.date_local;
    byVenue.set(venueId, r);
  }
  return [...byVenue.values()].sort((a, b) => b.matches - a.matches || a.venueId.localeCompare(b.venueId));
}

export type ClubIndex = {
  /** Club id → club name. */
  names: Map<string, string>;
  /** Venue/site id → club id. */
  clubOf: Map<string, string>;
  /** Clubs (sites rolled up) that have hosted a completed league match. */
  leagueClubs: number;
};

export type ClubVenueRow = { venue_id: string; name: string; parent_venue_id: string | null };
export type ClubLeagueRow = { venue_id: string; matches_completed: number | null };

/** Pure: builds the index from venue rows and per-venue league match counts. */
export function buildClubIndex(venues: ClubVenueRow[], league: ClubLeagueRow[]): ClubIndex {
  const ids = new Set(venues.map((v) => v.venue_id));
  const clubOf = new Map<string, string>();
  const names = new Map<string, string>();
  for (const v of venues) {
    const club = v.parent_venue_id && ids.has(v.parent_venue_id) ? v.parent_venue_id : v.venue_id;
    clubOf.set(v.venue_id, club);
    if (club === v.venue_id) names.set(v.venue_id, v.name);
  }
  const played = new Set<string>();
  for (const r of league) {
    if ((r.matches_completed ?? 0) > 0) played.add(clubOf.get(r.venue_id) ?? r.venue_id);
  }
  return { names, clubOf, leagueClubs: played.size };
}
