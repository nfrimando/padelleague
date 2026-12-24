// Public shapes for the /courts map. Only columns granted to anon are listed here; internal
// columns (notes, confidence, history detail) are not readable by the site at all.

export const VENUE_STATUSES = ["Open", "Unconfirmed", "Planned", "Temporarily closed", "Closed"] as const;
export type VenueStatus = (typeof VENUE_STATUSES)[number];

export type DatePrecision = "Exact" | "Month" | "Year" | "No later than";

export const SURFACE_COLORS = ["Blue", "Green", "Pink", "Red", "Grey", "Purple", "Orange", "Terracotta", "Black", "Other"] as const;
export type SurfaceColor = (typeof SURFACE_COLORS)[number];

export const COVERS = ["Indoor", "Roofed", "Outdoor", "Unknown"] as const;
export type Cover = (typeof COVERS)[number];

export const CHANGE_TYPES = ["New venue", "Closure", "Court count", "Court color", "Dates", "Other"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export type VenueRow = {
  venue_id: string;
  name: string;
  status: VenueStatus;
  city: string | null;
  province: string | null;
  region: string | null;
  opened_on: string | null;
  opened_precision: DatePrecision | null;
  closed_on: string | null;
  closed_precision: DatePrecision | null;
  venue_type: string | null;
  access: string | null;
  operator: string | null;
  aliases: string[] | null;
  booking_url: string | null;
  latitude: number | null;
  longitude: number | null;
  google_place_id: string | null;
  last_checked: string | null;
  source_1: string | null;
  source_2: string | null;
  /** Set when this row is a site of another club (a second location with its own coordinates). */
  parent_venue_id: string | null;
  /** Short name of the location within its club, e.g. "Pavilion". */
  site_label: string | null;
  /** Set when an admin checked the club: it shows a badge and is locked for community edits. */
  verified_at?: string | null;
};

export type CourtRow = {
  court_id: string;
  venue_id: string;
  court_label: string | null;
  surface_color: SurfaceColor | null;
  color_basis: string | null;
  cover: Cover | null;
  glass: string | null;
  status: VenueStatus;
  added_on: string | null;
  added_precision: DatePrecision | null;
  removed_on: string | null;
  removed_precision: DatePrecision | null;
};

export type VenueNameRow = {
  id: number;
  venue_id: string;
  name: string;
  used_from: string | null;
  used_from_precision: DatePrecision | null;
  used_until: string | null;
  used_until_precision: DatePrecision | null;
  source: string | null;
};

export type HistoryRow = {
  id: number;
  venue_id: string;
  event: string;
  event_date: string | null;
  date_precision: DatePrecision | null;
  source: string | null;
};

export type ColorShare = { color: SurfaceColor | null; count: number };

/** League matches played at a venue (from `get_venue_league_stats`, completed matches only). */
export type VenueLeague = {
  matches: number;
  upcoming: number;
  firstMatch: string | null;
  lastMatch: string | null;
  players: number;
  sets: number;
  games: number;
  bagels: number;
};

/** One player's record at a venue (from `get_venue_league_players`). Ids only: identity is applied client-side. */
export type VenueLeaguePlayer = {
  playerId: string;
  matches: number;
  wins: number;
  losses: number;
  lastMatch: string | null;
};

/** One location of a club. A club with sites lists itself first, then its sites. */
export type VenueSite = {
  venue_id: string;
  name: string;
  label: string;
  status: VenueStatus;
  latitude: number | null;
  longitude: number | null;
  courtsRecorded: number;
  courtsOpen: number;
  /** Completed league matches at this location only. */
  leagueMatches: number;
};

/** The latest live edit of a club (or one of its sites). `by` is a public label: a nickname, "the league" or "a community member". */
/**
 * The community members who added or edited a club (admin edits are never counted). Names are
 * player nicknames; editors without a nickname only add to `unnamed`.
 */
export type Contributors = { addedBy: string | null; editors: string[]; unnamed: number; lastAt: string | null };

export type Venue = VenueRow & {
  /** Community members who added or edited it (from `venue_revisions`, admins excluded). */
  contributors?: Contributors | null;
  aliases: string[];
  courts: CourtRow[];
  pastNames: VenueNameRow[];
  history: HistoryRow[];
  courtsRecorded: number;
  courtsOpen: number;
  /** Surface colours across the venue's courts, null = colour not known. Largest first. */
  colors: ColorShare[];
  covers: Cover[];
  hasLocation: boolean;
  /** Null when the league has never played here. */
  league: VenueLeague | null;
  /** Approved cover photo path in the venue-photos bucket. */
  coverPhoto: string | null;
  /** CSS object-position for the cover (admin-set focal point); null = centred. */
  coverFocus: string | null;
  /**
   * The club's locations when it has more than one (itself + its sites), else empty.
   * Courts, colours and league stats above already include every site.
   */
  sites: VenueSite[];
  /** Dev only: coordinates are fake fixtures, never real data. */
  fakeLocation?: boolean;
};

export type CourtsTotals = {
  /** Clubs on the list (a club with several sites counts once). */
  venues: number;
  /** Map pins: clubs plus their extra sites. */
  locations: number;
  venuesByStatus: Record<VenueStatus, number>;
  /** By what the place is (`venueTypeKey`); "" = type not set. */
  venuesByType: Record<string, number>;
  verified: number;
  /** Venues with no courts recorded yet (their count is unknown, not zero). */
  venuesWithoutCourts: number;
  courtsRecorded: number;
  courtsOpen: number;
  regions: number;
  withLocation: number;
  /** Venues the league has played at, and the matches played there. */
  leagueVenues: number;
  leagueMatches: number;
};

export type CourtsData = {
  venues: Venue[];
  totals: CourtsTotals;
  asOf: string | null;
  error: string | null;
};
