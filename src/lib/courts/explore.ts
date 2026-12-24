// Pure helpers for the /courts list: URL filters, search and sorting.
import type { Venue, VenueStatus } from "./types";

export type CourtsFilter = { region: string; status: string; cover: string; color: string; q: string };

export const EMPTY_COURTS_FILTER: CourtsFilter = { region: "", status: "", cover: "", color: "", q: "" };

type ParamsLike = { get(name: string): string | null };

export function parseCourtsFilter(params: ParamsLike): CourtsFilter {
  return {
    region: params.get("region") ?? "",
    status: params.get("status") ?? "",
    cover: params.get("cover") ?? "",
    color: params.get("color") ?? "",
    q: params.get("q") ?? "",
  };
}

/** Filters set in the panel (search is shown separately, so it's not counted). */
export function activeCourtsFilterCount(f: CourtsFilter): number {
  return [f.region, f.status, f.cover, f.color].filter(Boolean).length;
}

export function venueMatches(v: Venue, f: CourtsFilter): boolean {
  if (f.region && v.region !== f.region) return false;
  if (f.status && v.status !== f.status) return false;
  if (f.cover && !v.courts.some((c) => (c.cover ?? "Unknown") === f.cover)) return false;
  if (f.color === "Unknown" && !v.colors.some((c) => c.color === null)) return false;
  if (f.color && f.color !== "Unknown" && !v.colors.some((c) => c.color === f.color)) return false;
  if (f.q.trim()) {
    const hay = [v.name, ...v.aliases, ...v.pastNames.map((n) => n.name), ...v.sites.flatMap((x) => [x.name, x.label]), v.city, v.province, v.region, v.operator]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!f.q.toLowerCase().trim().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

// ─── Sorting ─────────────────────────────────────────────────────────────────

export type CourtsSortKey = "league" | "rated" | "courts" | "name";
export const DEFAULT_COURTS_SORT: CourtsSortKey = "league";

export const COURTS_SORT_OPTIONS: Array<{ key: CourtsSortKey; label: string; hint: string }> = [
  { key: "league", label: "League favourites", hint: "Where the league plays most" },
  { key: "rated", label: "Top rated", hint: "Best player reviews (2+ reviews)" },
  { key: "courts", label: "Most courts", hint: "Biggest clubs first" },
  { key: "name", label: "A–Z", hint: "By name" },
];

export function parseCourtsSort(params: ParamsLike): CourtsSortKey {
  const s = params.get("sort");
  return COURTS_SORT_OPTIONS.some((o) => o.key === s) ? (s as CourtsSortKey) : DEFAULT_COURTS_SORT;
}

const STATUS_RANK: Record<VenueStatus, number> = {
  Open: 0, "Temporarily closed": 1, Planned: 2, Unconfirmed: 3, Closed: 4,
};

/** Average rating once a venue has 2+ reviews; -1 otherwise (sorts last). */
export const MIN_REVIEWS_TO_RANK = 2;
const ratedScore = (v: Venue) => (v.rating && v.rating.count >= MIN_REVIEWS_TO_RANK ? v.rating.average : -1);

/** A new sorted array. Closed venues always sink below the rest. */
export function sortVenues(venues: Venue[], key: CourtsSortKey): Venue[] {
  const closedLast = (a: Venue, b: Venue) => Number(a.status === "Closed") - Number(b.status === "Closed");
  const byName = (a: Venue, b: Venue) => a.name.localeCompare(b.name);
  const byStatus = (a: Venue, b: Venue) => STATUS_RANK[a.status] - STATUS_RANK[b.status];
  const cmp: Record<CourtsSortKey, (a: Venue, b: Venue) => number> = {
    league: (a, b) =>
      closedLast(a, b) || (b.league?.matches ?? 0) - (a.league?.matches ?? 0) || byStatus(a, b) || byName(a, b),
    rated: (a, b) =>
      closedLast(a, b) || ratedScore(b) - ratedScore(a) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0) || byName(a, b),
    courts: (a, b) =>
      closedLast(a, b) || b.courtsOpen - a.courtsOpen || b.courtsRecorded - a.courtsRecorded || byName(a, b),
    name: (a, b) => closedLast(a, b) || byName(a, b),
  };
  return venues.slice().sort(cmp[key]);
}

// ─── Labels ──────────────────────────────────────────────────────────────────

/** "Private" / "Members only" for courts the public can't book; null for public or unknown. */
export function accessBadge(access: string | null): string | null {
  if (!access) return null;
  const a = access.trim().toLowerCase();
  if (a === "private") return "Private";
  if (a === "members") return "Members only";
  return null;
}

export function courtsCountText(v: Venue): string {
  if (v.courtsRecorded === 0) return "Courts unknown";
  const rec = `${v.courtsRecorded} court${v.courtsRecorded === 1 ? "" : "s"}`;
  if (v.status === "Open" && v.courtsOpen !== v.courtsRecorded) return `${rec} · ${v.courtsOpen} open`;
  return rec;
}

/** "playtomic.com" from a URL; null if it isn't one. */
export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

