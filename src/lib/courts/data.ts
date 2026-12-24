import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { assembleVenues, computeAsOf, computeTotals } from "./assemble";
import { withFakeCoords } from "./fixtures";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import type {
  CourtRow, CourtsData, HistoryRow, LastEdit, Venue, VenueLeague, VenueLeaguePlayer, VenueNameRow, VenueRow,
} from "./types";
import type { VenuePhoto } from "./community";
import { photoFocus } from "./photos";

// Explicit column lists: anon has column-level SELECT grants only, so `select=*` is refused.
const VENUE_COLS =
  "venue_id,name,status,city,province,region,opened_on,opened_precision,closed_on,closed_precision," +
  "venue_type,access,operator,aliases,booking_url,latitude,longitude,google_place_id,last_checked,source_1,source_2,parent_venue_id,site_label";
const COURT_COLS =
  "court_id,venue_id,court_label,surface_color,color_basis,cover,glass,status,added_on,added_precision,removed_on,removed_precision";
const NAME_COLS = "id,venue_id,name,used_from,used_from_precision,used_until,used_until_precision,source";
const HISTORY_COLS = "id,venue_id,event,event_date,date_precision,source";

export const COURTS_CACHE_TAG = "courts";

type LeagueStatsRow = {
  venue_id: string;
  matches_completed: number;
  matches_upcoming: number;
  first_match_date: string | null;
  last_match_date: string | null;
  players: number;
  sets: number;
  games: number;
  bagels: number;
};

const PHOTO_COLS = "id,venue_id,storage_path,width,height,caption,credit_name,is_cover,created_at";

/** Approved photos, cover first; without focus columns until migration 20261225000004 is applied. */
async function selectVenuePhotos(sb: ReturnType<typeof anonClient>, venueId: string) {
  const run = (cols: string) =>
    sb.from("venue_photos").select(cols).eq("venue_id", venueId)
      .order("is_cover", { ascending: false }).order("created_at", { ascending: false }).limit(60);
  const withFocus = await run(`${PHOTO_COLS},focus_x,focus_y`);
  return withFocus.error ? run(PHOTO_COLS) : withFocus;
}

type CoverRow = { venue_id: string; storage_path: string; focus_x?: number | null; focus_y?: number | null };

/** Cover photos with their focal point; falls back to centred covers until the focus columns exist. */
async function selectCovers(sb: ReturnType<typeof anonClient>) {
  const withFocus = await sb.from("venue_photos").select("venue_id,storage_path,focus_x,focus_y").eq("is_cover", true).range(0, 4999);
  if (!withFocus.error) return withFocus;
  return sb.from("venue_photos").select("venue_id,storage_path").eq("is_cover", true).range(0, 4999);
}

function anonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env vars are not set");
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Venues with the verified badge; without it until migration 20261227000001 is applied. */
async function selectVenueRows(sb: ReturnType<typeof anonClient>) {
  const withWiki = await sb.from("venues").select(`${VENUE_COLS},verified_at`).range(0, 4999);
  return withWiki.error ? sb.from("venues").select(VENUE_COLS).range(0, 4999) : withWiki;
}

async function fetchRaw() {
  const sb = anonClient();

  const [v, c, n, h, l, p] = await Promise.all([
    selectVenueRows(sb),
    sb.from("courts").select(COURT_COLS).range(0, 9999),
    sb.from("venue_names").select(NAME_COLS).range(0, 4999),
    sb.from("venue_status_history").select(HISTORY_COLS).range(0, 9999),
    sb.rpc("get_venue_league_stats"),
    selectCovers(sb),
  ]);
  const err = v.error ?? c.error ?? n.error ?? h.error;
  // Throwing keeps a failed read out of the cache.
  if (err) throw new Error(err.message);
  return {
    venues: (v.data ?? []) as unknown as VenueRow[],
    courts: (c.data ?? []) as unknown as CourtRow[],
    names: (n.data ?? []) as unknown as VenueNameRow[],
    history: (h.data ?? []) as unknown as HistoryRow[],
    // League stats are a bonus: if the RPC fails the map still loads, without them.
    league: l.error ? [] : ((l.data ?? []) as LeagueStatsRow[]),
    // Cover photos are optional too.
    covers: p.error ? [] : ((p.data ?? []) as CoverRow[]),
  };
}

function leagueMap(rows: LeagueStatsRow[]): Map<string, VenueLeague> {
  return new Map(
    rows.map((r) => [
      r.venue_id,
      {
        matches: Number(r.matches_completed ?? 0),
        upcoming: Number(r.matches_upcoming ?? 0),
        firstMatch: r.first_match_date ?? null,
        lastMatch: r.last_match_date ?? null,
        players: Number(r.players ?? 0),
        sets: Number(r.sets ?? 0),
        games: Number(r.games ?? 0),
        bagels: Number(r.bagels ?? 0),
      },
    ]),
  );
}

const getRawCached = unstable_cache(fetchRaw, ["courts-data-v7"], {
  revalidate: 300,
  tags: [COURTS_CACHE_TAG],
});

/**
 * The latest unreverted edit per venue id, with a public label for who made it: the editor's
 * nickname when their sign-in email is a player's, "the league" for admin edits, else "a
 * community member". Never their name, email or user id. Server-only (service client).
 */
async function fetchLastEdits(): Promise<Record<string, LastEdit>> {
  const db = getServerServiceClient();
  const { data, error } = await db
    .from("venue_revisions")
    .select("venue_id,user_id,is_admin,created_at")
    .is("reverted_at", null)
    .order("created_at", { ascending: false })
    .range(0, 9999);
  if (error) throw new Error(error.message);

  const latest = new Map<string, { user_id: string | null; is_admin: boolean; created_at: string }>();
  for (const r of (data ?? []) as { venue_id: string; user_id: string | null; is_admin: boolean; created_at: string }[]) {
    if (!latest.has(r.venue_id)) latest.set(r.venue_id, r);
  }

  const userIds = [...new Set([...latest.values()].filter((r) => !r.is_admin && r.user_id).map((r) => r.user_id!))];
  const emailByUser = new Map<string, string>();
  await Promise.all(
    userIds.slice(0, 300).map(async (id) => {
      const { data: u } = await db.auth.admin.getUserById(id);
      if (u?.user?.email) emailByUser.set(id, u.user.email.toLowerCase());
    }),
  );
  const nickByEmail = new Map<string, string>();
  const emails = [...new Set(emailByUser.values())];
  if (emails.length > 0) {
    const { data: players } = await db.from("players").select("email,nickname").in("email", emails);
    for (const p of (players ?? []) as { email: string | null; nickname: string | null }[]) {
      if (p.email && p.nickname?.trim()) nickByEmail.set(p.email.toLowerCase(), p.nickname.trim());
    }
  }

  const out: Record<string, LastEdit> = {};
  for (const [venueId, r] of latest) {
    const email = r.user_id ? emailByUser.get(r.user_id) : undefined;
    const by = r.is_admin ? "the league" : (email && nickByEmail.get(email)) || "a community member";
    out[venueId] = { by, at: r.created_at };
  }
  return out;
}

const getLastEditsCached = unstable_cache(fetchLastEdits, ["courts-last-edits-v1"], {
  revalidate: 300,
  tags: [COURTS_CACHE_TAG],
});

/** Last edits are a bonus: if they fail (or there's no service key) the map still loads. */
async function getLastEdits(): Promise<Record<string, LastEdit>> {
  try {
    return await getLastEditsCached();
  } catch (e) {
    console.error("[courts] failed to load last edits:", e);
    return {};
  }
}

export async function getCourtsData(): Promise<CourtsData> {
  try {
    const [raw, edits] = await Promise.all([getRawCached(), getLastEdits()]);
    const venues = withFakeCoords(assembleVenues(raw.venues, raw.courts, raw.names, raw.history, leagueMap(raw.league), {
        covers: new Map(raw.covers.map((x) => [x.venue_id, { path: x.storage_path, focus: photoFocus(x.focus_x, x.focus_y) }])),
      }),
    ).map((v) => ({ ...v, lastEdit: latestEdit([v.venue_id, ...v.sites.map((s) => s.venue_id)], edits) }));
    return { venues, totals: computeTotals(venues), asOf: computeAsOf(venues), error: null };
  } catch (e) {
    console.error("[courts] failed to load data:", e);
    return { venues: [], totals: computeTotals([]), asOf: null, error: "load_failed" };
  }
}

/** A club's latest edit across itself and its sites. */
function latestEdit(ids: string[], edits: Record<string, LastEdit>): LastEdit | null {
  let best: LastEdit | null = null;
  for (const id of ids) {
    const e = edits[id];
    if (e && (!best || e.at > best.at)) best = e;
  }
  return best;
}

/**
 * The club for an id, or null if unknown. A site's id returns its club, so callers
 * compare `venue_id` to redirect site URLs to the club page.
 */
export async function getVenue(venueId: string): Promise<Venue | null> {
  const data = await getCourtsData();
  return (
    data.venues.find((v) => v.venue_id === venueId) ??
    data.venues.find((v) => v.sites.some((s) => s.venue_id === venueId)) ??
    null
  );
}

async function fetchVenuePlayers(venueId: string): Promise<VenueLeaguePlayer[]> {
  const { data, error } = await anonClient().rpc("get_venue_league_players", { p_venue_id: venueId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<{ player_id: number; matches: number; wins: number; losses: number; last_match_date: string | null }>).map(
    (r) => ({
      playerId: String(r.player_id),
      matches: Number(r.matches ?? 0),
      wins: Number(r.wins ?? 0),
      losses: Number(r.losses ?? 0),
      lastMatch: r.last_match_date ?? null,
    }),
  );
}

const getVenuePlayersCached = unstable_cache(fetchVenuePlayers, ["courts-venue-players-v1"], {
  revalidate: 300,
  tags: [COURTS_CACHE_TAG],
});

/** Every player's record at a venue, best first. Empty on error. */
export async function getVenueLeaguePlayers(venueId: string): Promise<VenueLeaguePlayer[]> {
  try {
    return await getVenuePlayersCached(venueId);
  } catch (e) {
    console.error("[courts] failed to load venue players:", e);
    return [];
  }
}

async function fetchVenueCommunity(venueId: string): Promise<{ photos: VenuePhoto[] }> {
  const p = await selectVenuePhotos(anonClient(), venueId);
  if (p.error) throw new Error(p.error.message);
  return { photos: (p.data ?? []) as unknown as VenuePhoto[] };
}

const getVenueCommunityCached = unstable_cache(fetchVenueCommunity, ["courts-venue-community-v3"], {
  revalidate: 300,
  tags: [COURTS_CACHE_TAG],
});

/** Approved photos for one venue. Empty on error. */
export async function getVenueCommunity(venueId: string): Promise<{ photos: VenuePhoto[] }> {
  try {
    return await getVenueCommunityCached(venueId);
  } catch (e) {
    console.error("[courts] failed to load photos:", e);
    return { photos: [] };
  }
}
