import type {
  ColorShare, CourtRow, CourtsTotals, Cover, HistoryRow, Venue, VenueLeague, VenueNameRow, VenueRow, VenueStatus,
} from "./types";
import { VENUE_STATUSES } from "./types";

const STATUS_ORDER: Record<VenueStatus, number> = {
  Open: 0, "Temporarily closed": 1, Planned: 2, Unconfirmed: 3, Closed: 4,
};

/** Join the four public tables into venue objects. Counts are always calculated, never stored. */
export function assembleVenues(
  venues: VenueRow[],
  courts: CourtRow[],
  names: VenueNameRow[],
  history: HistoryRow[],
  league: Map<string, VenueLeague> = new Map(),
  extras: {
    ratings?: Map<string, { count: number; average: number }>;
    covers?: Map<string, string>;
  } = {},
): Venue[] {
  const by = <T extends { venue_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(r.venue_id, [...(m.get(r.venue_id) ?? []), r]);
    return m;
  };
  const courtsBy = by(courts);
  const namesBy = by(names);
  const historyBy = by(history);

  return venues
    .map((v): Venue => {
      const cs = (courtsBy.get(v.venue_id) ?? []).slice().sort((a, b) =>
        a.court_id.localeCompare(b.court_id, undefined, { numeric: true }),
      );
      const colorCounts = new Map<string, ColorShare>();
      for (const c of cs) {
        const k = c.surface_color ?? "";
        const cur = colorCounts.get(k) ?? { color: c.surface_color ?? null, count: 0 };
        cur.count += 1;
        colorCounts.set(k, cur);
      }
      const colors = [...colorCounts.values()].sort(
        (a, b) => (a.color === null ? 1 : 0) - (b.color === null ? 1 : 0) || b.count - a.count,
      );
      const covers = [...new Set(cs.map((c) => c.cover).filter((c): c is Cover => !!c))];
      const hasLocation = v.latitude != null && v.longitude != null;
      return {
        ...v,
        latitude: v.latitude != null ? Number(v.latitude) : null,
        longitude: v.longitude != null ? Number(v.longitude) : null,
        aliases: v.aliases ?? [],
        courts: cs,
        // The current name lives on venues.name; venue_names may also contain it.
        pastNames: (namesBy.get(v.venue_id) ?? []).filter((n) => n.name !== v.name),
        history: (historyBy.get(v.venue_id) ?? []).slice().sort((a, b) => {
          if (a.event_date && b.event_date) return a.event_date.localeCompare(b.event_date);
          if (a.event_date) return -1;
          if (b.event_date) return 1;
          return a.id - b.id;
        }),
        courtsRecorded: cs.length,
        courtsOpen: cs.filter((c) => c.status === "Open").length,
        colors,
        covers,
        hasLocation,
        league: league.get(v.venue_id) ?? null,
        rating: extras.ratings?.get(v.venue_id) ?? null,
        coverPhoto: extras.covers?.get(v.venue_id) ?? null,
      };
    })
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
}

export function computeTotals(venues: Venue[]): CourtsTotals {
  const venuesByStatus = Object.fromEntries(VENUE_STATUSES.map((s) => [s, 0])) as Record<VenueStatus, number>;
  for (const v of venues) venuesByStatus[v.status] += 1;
  return {
    venues: venues.length,
    venuesByStatus,
    courtsRecorded: venues.reduce((n, v) => n + v.courtsRecorded, 0),
    courtsOpen: venues.reduce((n, v) => n + v.courtsOpen, 0),
    regions: new Set(venues.map((v) => v.region).filter(Boolean)).size,
    withLocation: venues.filter((v) => v.hasLocation).length,
    leagueVenues: venues.filter((v) => (v.league?.matches ?? 0) > 0).length,
    leagueMatches: venues.reduce((n, v) => n + (v.league?.matches ?? 0), 0),
  };
}

/** Latest last_checked across venues: the page's "as of" date. */
export function computeAsOf(venues: Venue[]): string | null {
  return venues.reduce<string | null>((max, v) => (v.last_checked && (!max || v.last_checked > max) ? v.last_checked : max), null);
}
