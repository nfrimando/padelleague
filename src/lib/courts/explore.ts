// Pure helpers for the /courts list: URL filters, search and sorting.
import { formatExactDate } from "./dates";
import { isHomeVenueType } from "./inputs";
import type { Contributors, Venue, VenueStatus } from "./types";

export type CourtsFilter = { region: string; status: string; type: string; cover: string; color: string; verified: string; q: string };

export const EMPTY_COURTS_FILTER: CourtsFilter = { region: "", status: "", type: "", cover: "", color: "", verified: "", q: "" };

type ParamsLike = { get(name: string): string | null };

export function parseCourtsFilter(params: ParamsLike): CourtsFilter {
  return {
    region: params.get("region") ?? "",
    status: params.get("status") ?? "",
    type: params.get("type") ?? "",
    cover: params.get("cover") ?? "",
    color: params.get("color") ?? "",
    verified: params.get("verified") === "1" || params.get("verified") === "0" ? (params.get("verified") as string) : "",
    q: params.get("q") ?? "",
  };
}

/** Filters set in the panel (search is shown separately, so it's not counted). */
export function activeCourtsFilterCount(f: CourtsFilter): number {
  return [f.region, f.status, f.type, f.cover, f.color, f.verified].filter(Boolean).length;
}

export function venueMatches(v: Venue, f: CourtsFilter): boolean {
  if (f.region && v.region !== f.region) return false;
  if (f.status && v.status !== f.status) return false;
  if (f.type && venueTypeKey(v.venue_type) !== f.type) return false;
  if (f.verified === "1" && !v.verified_at) return false;
  if (f.verified === "0" && v.verified_at) return false;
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

export type CourtsSortKey = "league" | "courts" | "name";
export const DEFAULT_COURTS_SORT: CourtsSortKey = "league";

export const COURTS_SORT_OPTIONS: Array<{ key: CourtsSortKey; label: string; hint: string }> = [
  { key: "league", label: "League favourites", hint: "Where the league plays most" },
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


/** A new sorted array. Closed venues always sink below the rest. */
export function sortVenues(venues: Venue[], key: CourtsSortKey): Venue[] {
  const closedLast = (a: Venue, b: Venue) => Number(a.status === "Closed") - Number(b.status === "Closed");
  const byName = (a: Venue, b: Venue) => a.name.localeCompare(b.name);
  const byStatus = (a: Venue, b: Venue) => STATUS_RANK[a.status] - STATUS_RANK[b.status];
  const cmp: Record<CourtsSortKey, (a: Venue, b: Venue) => number> = {
    league: (a, b) =>
      closedLast(a, b) || (b.league?.matches ?? 0) - (a.league?.matches ?? 0) || byStatus(a, b) || byName(a, b),
    courts: (a, b) =>
      closedLast(a, b) || b.courtsOpen - a.courtsOpen || b.courtsRecorded - a.courtsRecorded || byName(a, b),
    name: (a, b) => closedLast(a, b) || byName(a, b),
  };
  return venues.slice().sort(cmp[key]);
}

// ─── Labels ──────────────────────────────────────────────────────────────────

/** Who can play, for courts the public can't just book; null for public or unknown. */
export function accessBadge(access: string | null): string | null {
  if (!access) return null;
  const a = access.trim().toLowerCase();
  if (a === "private") return "Private";
  if (a === "members") return "Members only";
  if (a === "residents") return "Residents only";
  if (a === "guests") return "Guests only";
  return null;
}

/** The stored type with legacy values folded in ("Private club" is a Club; its access says the rest). */
export function venueTypeKey(type: string | null | undefined): string | null {
  if (!type) return null;
  return type === "Private club" ? "Club" : type;
}

const TYPE_LABELS: Record<string, string> = {
  Institution: "Company / school",
  "Public court": "Public court",
  "Private home": "Private home",
};

/** Display label for a venue type ("Company / school" for Institution). */
export function venueTypeLabel(type: string | null | undefined): string | null {
  const key = venueTypeKey(type);
  return key ? (TYPE_LABELS[key] ?? key) : null;
}

/** The type worth showing next to the location: anything but a plain club. */
export function venueTypeTag(type: string | null | undefined): string | null {
  const key = venueTypeKey(type);
  return key && key !== "Club" ? venueTypeLabel(key) : null;
}

/** Homes, rentals and residential courts: the pin is approximate (~1 km) by design. */
export function hasApproximateLocation(type: string | null | undefined): boolean {
  return isHomeVenueType(venueTypeKey(type));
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


/** The Manila calendar day of a timestamp, e.g. "Dec 20, 2026". Same on server and client. */
function manilaDay(iso: string): string | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return formatExactDate(new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 10));
}

/** "Ana", "Ana and Ben", "Ana, Ben and Cy", with unnamed editors as "2 members". */
function joinNames(names: string[], unnamed: number): string {
  const parts = [...names];
  if (unnamed > 0) parts.push(parts.length ? `${unnamed} other${unnamed === 1 ? "" : "s"}` : `${unnamed} member${unnamed === 1 ? "" : "s"}`);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function hasCredit(c: Contributors | null | undefined): c is Contributors {
  return !!c && (!!c.addedBy || c.editors.length > 0 || c.unnamed > 0);
}

/** Who to credit on a tile or the map card, e.g. "Added by Migs · improved by Ana +2". Null when nobody. */
export function contributorShort(c: Contributors | null | undefined): string | null {
  if (!hasCredit(c)) return null;
  const extra = c.editors.length + c.unnamed;
  if (c.addedBy) {
    if (extra === 0) return `Added by ${c.addedBy}`;
    const first = c.editors[0];
    return first
      ? `Added by ${c.addedBy} · improved by ${first}${extra > 1 ? ` +${extra - 1}` : ""}`
      : `Added by ${c.addedBy} · improved by ${joinNames([], c.unnamed)}`;
  }
  if (c.editors.length <= 2) return `Improved by ${joinNames(c.editors, c.unnamed)}`;
  return `Improved by ${c.editors[0]} and ${extra - 1} others`;
}

/** The club page's full credit: "Added by Migs. Improved by Ana, Ben and Cy." Null when nobody. */
export function contributorFull(c: Contributors | null | undefined): string | null {
  if (!hasCredit(c)) return null;
  const parts: string[] = [];
  if (c.addedBy) parts.push(`Added by ${c.addedBy}.`);
  if (c.editors.length + c.unnamed > 0) parts.push(`Improved by ${joinNames(c.editors, c.unnamed)}.`);
  return parts.join(" ");
}

/** The tooltip: "Last community edit Dec 20, 2026". */
export function contributorTooltip(c: Contributors | null | undefined): string | null {
  const day = c?.lastAt ? manilaDay(c.lastAt) : null;
  return day ? `Last community edit ${day}` : null;
}
