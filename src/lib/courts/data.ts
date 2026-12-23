import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { assembleVenues, computeAsOf, computeTotals } from "./assemble";
import { withFakeCoords } from "./fixtures";
import type { CourtRow, CourtsData, HistoryRow, VenueNameRow, VenueRow } from "./types";

// Explicit column lists: anon has column-level SELECT grants only, so `select=*` is refused.
const VENUE_COLS =
  "venue_id,name,status,city,province,region,opened_on,opened_precision,closed_on,closed_precision," +
  "venue_type,access,operator,aliases,booking_url,latitude,longitude,google_place_id,last_checked,source_1,source_2";
const COURT_COLS =
  "court_id,venue_id,court_label,surface_color,color_basis,cover,glass,status,added_on,added_precision,removed_on,removed_precision";
const NAME_COLS = "id,venue_id,name,used_from,used_from_precision,used_until,used_until_precision,source";
const HISTORY_COLS = "id,venue_id,event,event_date,date_precision,source";

export const COURTS_CACHE_TAG = "courts";

async function fetchRaw() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env vars are not set");
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const [v, c, n, h] = await Promise.all([
    sb.from("venues").select(VENUE_COLS).range(0, 4999),
    sb.from("courts").select(COURT_COLS).range(0, 9999),
    sb.from("venue_names").select(NAME_COLS).range(0, 4999),
    sb.from("venue_status_history").select(HISTORY_COLS).range(0, 9999),
  ]);
  const err = v.error ?? c.error ?? n.error ?? h.error;
  // Throwing keeps a failed read out of the cache.
  if (err) throw new Error(err.message);
  return {
    venues: (v.data ?? []) as unknown as VenueRow[],
    courts: (c.data ?? []) as unknown as CourtRow[],
    names: (n.data ?? []) as unknown as VenueNameRow[],
    history: (h.data ?? []) as unknown as HistoryRow[],
  };
}

const getRawCached = unstable_cache(fetchRaw, ["courts-data-v1"], {
  revalidate: 300,
  tags: [COURTS_CACHE_TAG],
});

export async function getCourtsData(): Promise<CourtsData> {
  try {
    const raw = await getRawCached();
    const venues = withFakeCoords(assembleVenues(raw.venues, raw.courts, raw.names, raw.history));
    return { venues, totals: computeTotals(venues), asOf: computeAsOf(venues), error: null };
  } catch (e) {
    console.error("[courts] failed to load data:", e);
    return { venues: [], totals: computeTotals([]), asOf: null, error: "load_failed" };
  }
}
