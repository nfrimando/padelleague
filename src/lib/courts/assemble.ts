import type {
  ColorShare, CourtRow, CourtsTotals, Cover, HistoryRow, Venue, VenueLeague, VenueNameRow, VenueRow, VenueSite, VenueStatus,
} from "./types";
import { VENUE_STATUSES } from "./types";
import { venueTypeKey } from "./explore";

const STATUS_ORDER: Record<VenueStatus, number> = {
  Open: 0, "Temporarily closed": 1, Planned: 2, Unconfirmed: 3, Closed: 4,
};

function colorShares(courts: CourtRow[]): ColorShare[] {
  const counts = new Map<string, ColorShare>();
  for (const c of courts) {
    const k = c.surface_color ?? "";
    const cur = counts.get(k) ?? { color: c.surface_color ?? null, count: 0 };
    cur.count += 1;
    counts.set(k, cur);
  }
  return [...counts.values()].sort(
    (a, b) => (a.color === null ? 1 : 0) - (b.color === null ? 1 : 0) || b.count - a.count,
  );
}

/**
 * Join the four public tables into clubs. Counts are always calculated, never stored.
 * Sites (rows with `parent_venue_id`) are folded into their club; see `foldSites`.
 */
export function assembleVenues(
  venues: VenueRow[],
  courts: CourtRow[],
  names: VenueNameRow[],
  history: HistoryRow[],
  league: Map<string, VenueLeague> = new Map(),
  extras: {
    covers?: Map<string, { path: string; focus: string }>;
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

  const all = venues
    .map((v): Venue => {
      const cs = (courtsBy.get(v.venue_id) ?? []).slice().sort((a, b) =>
        a.court_id.localeCompare(b.court_id, undefined, { numeric: true }),
      );
      const colors = colorShares(cs);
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
        coverPhoto: extras.covers?.get(v.venue_id)?.path ?? null,
        coverFocus: extras.covers?.get(v.venue_id)?.focus ?? null,
        sites: [],
      };
    });

  return foldSites(all)
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
}

/**
 * A club with sites becomes one entry: courts, colours and covers cover every site, and
 * `sites` lists each location (the club first). League stats already roll up in the RPC,
 * so a site's own match count is read from its own row and the club's is the remainder.
 * A site whose club is missing stays on its own.
 */
export function foldSites(all: Venue[]): Venue[] {
  const ids = new Set(all.map((v) => v.venue_id));
  const sitesOf = new Map<string, Venue[]>();
  for (const v of all) {
    if (v.parent_venue_id && ids.has(v.parent_venue_id)) {
      sitesOf.set(v.parent_venue_id, [...(sitesOf.get(v.parent_venue_id) ?? []), v]);
    }
  }
  return all
    .filter((v) => !(v.parent_venue_id && ids.has(v.parent_venue_id)))
    .map((club) => {
      const kids = (sitesOf.get(club.venue_id) ?? []).sort((a, b) => a.name.localeCompare(b.name));
      if (kids.length === 0) return club;
      const members = [club, ...kids];
      const courts = members.flatMap((m) => m.courts);
      const kidMatches = kids.reduce((n, k) => n + (k.league?.matches ?? 0), 0);
      const sites: VenueSite[] = members.map((m) => ({
        venue_id: m.venue_id,
        name: m.name,
        label: m.site_label ?? m.name,
        status: m.status,
        latitude: m.latitude,
        longitude: m.longitude,
        courtsRecorded: m.courtsRecorded,
        courtsOpen: m.courtsOpen,
        leagueMatches: m === club ? Math.max(0, (club.league?.matches ?? 0) - kidMatches) : (m.league?.matches ?? 0),
      }));
      return {
        ...club,
        courts,
        courtsRecorded: courts.length,
        courtsOpen: courts.filter((c) => c.status === "Open").length,
        colors: colorShares(courts),
        covers: [...new Set(courts.map((c) => c.cover).filter((c): c is Cover => !!c))],
        hasLocation: members.some((m) => m.hasLocation),
        sites,
      };
    });
}

/** Every mapped location: a club's sites, or the club itself. Only ones with coordinates. */
export function venuePins(v: Venue): { venueId: string; siteId: string; label: string | null; latitude: number; longitude: number }[] {
  const locs = v.sites.length > 0
    ? v.sites.map((s) => ({ siteId: s.venue_id, label: s.label, latitude: s.latitude, longitude: s.longitude }))
    : [{ siteId: v.venue_id, label: null, latitude: v.latitude, longitude: v.longitude }];
  return locs
    .filter((l): l is typeof l & { latitude: number; longitude: number } => l.latitude != null && l.longitude != null)
    .map((l) => ({ venueId: v.venue_id, ...l }));
}

/** Club id for any venue id (a site maps to its club). */
export function clubIdIndex(clubs: Venue[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of clubs) {
    m.set(c.venue_id, c.venue_id);
    for (const s of c.sites) m.set(s.venue_id, c.venue_id);
  }
  return m;
}

/** Every venue id that belongs to a club: itself and its sites. */
export function clubVenueIds(v: Pick<Venue, "venue_id" | "sites">): string[] {
  return v.sites.length > 0 ? v.sites.map((s) => s.venue_id) : [v.venue_id];
}

export function computeTotals(venues: Venue[]): CourtsTotals {
  const venuesByStatus = Object.fromEntries(VENUE_STATUSES.map((s) => [s, 0])) as Record<VenueStatus, number>;
  const venuesByType: Record<string, number> = {};
  for (const v of venues) {
    venuesByStatus[v.status] += 1;
    const t = venueTypeKey(v.venue_type) ?? "";
    venuesByType[t] = (venuesByType[t] ?? 0) + 1;
  }
  return {
    venues: venues.length,
    locations: venues.reduce((n, v) => n + Math.max(1, v.sites.length), 0),
    venuesByStatus,
    venuesByType,
    verified: venues.filter((v) => !!v.verified_at).length,
    venuesWithoutCourts: venues.filter((v) => v.courtsRecorded === 0).length,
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
