import type { IndexedMatch, PlayerMatchIndex } from "@/lib/matchIndex";

/**
 * Per-event numbers derived from the cached match index (src/lib/useMatchIndex.ts):
 * match and player counts and standings. Pure, so it is unit-tested and shared
 * by /events and its detail page.
 *
 * No champions: `type = 'finals'` marks a whole finals stage (several matches
 * over days) and recent seasons have none, so matches can't tell who won.
 */

export type EventSummary = {
  eventId: number;
  /** Decided matches (completed or forfeit). */
  matches: number;
  /** Scheduled matches still to play. */
  scheduled: number;
  /** Distinct players across non-cancelled matches (0 until the player index loads). */
  players: number;
  firstDate: string | null;
  lastDate: string | null;
};

export type StandingRow = {
  playerId: string;
  played: number;
  wins: number;
  losses: number;
  /** 0–1 */
  winPct: number;
};

/** match id → team number → player ids. */
export type MatchRosters = Map<number, Map<number, string[]>>;

const isDecided = (m: IndexedMatch) =>
  (m.status === "completed" || m.status === "forfeit") && m.winner_team !== null;

/** Inverts the player index into rosters per match. */
export function buildMatchRosters(playerIndex: PlayerMatchIndex): MatchRosters {
  const rosters: MatchRosters = new Map();
  for (const [playerId, matches] of playerIndex) {
    for (const [matchId, team] of matches) {
      if (team === null) continue;
      let teams = rosters.get(matchId);
      if (!teams) {
        teams = new Map();
        rosters.set(matchId, teams);
      }
      const list = teams.get(team) ?? [];
      list.push(playerId);
      teams.set(team, list);
    }
  }
  return rosters;
}

/** One summary per event id that has matches. */
export function summarizeEvents(
  matches: IndexedMatch[],
  rosters: MatchRosters | null,
): Map<number, EventSummary> {
  const byEvent = new Map<number, EventSummary>();
  const playersByEvent = new Map<number, Set<string>>();

  for (const m of matches) {
    if (m.event_id === null) continue;
    let s = byEvent.get(m.event_id);
    if (!s) {
      s = {
        eventId: m.event_id,
        matches: 0,
        scheduled: 0,
        players: 0,
        firstDate: null,
        lastDate: null,
      };
      byEvent.set(m.event_id, s);
    }
    if (m.status === "cancelled") continue;
    if (m.status === "completed" || m.status === "forfeit") s.matches += 1;
    if (m.status === "scheduled") s.scheduled += 1;
    if (m.date_local) {
      if (!s.firstDate || m.date_local < s.firstDate) s.firstDate = m.date_local;
      if (!s.lastDate || m.date_local > s.lastDate) s.lastDate = m.date_local;
    }
    const teams = rosters?.get(m.match_id);
    if (teams) {
      let set = playersByEvent.get(m.event_id);
      if (!set) {
        set = new Set();
        playersByEvent.set(m.event_id, set);
      }
      for (const ids of teams.values()) ids.forEach((id) => set.add(id));
    }
  }

  for (const [eventId, s] of byEvent) {
    s.players = playersByEvent.get(eventId)?.size ?? 0;
  }
  return byEvent;
}

/**
 * W–L per player over the event's decided matches. Sorted by wins, then win %,
 * then matches played, then player id (stable).
 */
export function eventStandings(
  matches: IndexedMatch[],
  rosters: MatchRosters,
  eventId: number,
): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const m of matches) {
    if (m.event_id !== eventId || !isDecided(m)) continue;
    const teams = rosters.get(m.match_id);
    if (!teams) continue;
    for (const [team, ids] of teams) {
      for (const playerId of ids) {
        const row = rows.get(playerId) ?? { playerId, played: 0, wins: 0, losses: 0, winPct: 0 };
        row.played += 1;
        if (team === m.winner_team) row.wins += 1;
        else row.losses += 1;
        rows.set(playerId, row);
      }
    }
  }
  const list = Array.from(rows.values());
  for (const r of list) r.winPct = r.played > 0 ? r.wins / r.played : 0;
  return list.sort(
    (a, b) =>
      b.wins - a.wins ||
      b.winPct - a.winPct ||
      b.played - a.played ||
      a.playerId.localeCompare(b.playerId),
  );
}
