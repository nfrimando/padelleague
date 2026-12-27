// Parsing and validation for venue edits, shared by Admin › Courts and community suggestions.
// The database enforces the same rules; these give friendly messages first.
import {
  COVERS, SURFACE_COLORS, VENUE_STATUSES,
  type Cover, type DatePrecision, type SurfaceColor, type VenueStatus,
} from "./types";

// ─── Partial dates ───────────────────────────────────────────────────────────

export type PartialDate = { date: string; precision: DatePrecision };

function validDay(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * "2025" → Year, "2025-07" → Month, "2025-07-14" → Exact, "by 2025-07-14" → No later than.
 * Empty → null (unknown). Anything else → "invalid".
 */
export function parsePartialDate(text: string | null | undefined): PartialDate | null | "invalid" {
  const t = (text ?? "").trim().toLowerCase();
  if (!t) return null;
  let m = t.match(/^(\d{4})$/);
  if (m) return { date: `${m[1]}-01-01`, precision: "Year" };
  m = t.match(/^(\d{4})-(\d{1,2})$/);
  if (m) {
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return "invalid";
    return { date: `${m[1]}-${String(mo).padStart(2, "0")}-01`, precision: "Month" };
  }
  m = t.match(/^(by\s+)?(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {
    const [y, mo, d] = [Number(m[2]), Number(m[3]), Number(m[4])];
    if (!validDay(y, mo, d)) return "invalid";
    const date = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return { date, precision: m[1] ? "No later than" : "Exact" };
  }
  return "invalid";
}

/** The input text for a stored date + precision (inverse of parsePartialDate). */
export function partialDateText(date: string | null | undefined, precision: DatePrecision | null | undefined): string {
  if (!date || !precision) return "";
  const d = date.slice(0, 10);
  switch (precision) {
    case "Year":
      return d.slice(0, 4);
    case "Month":
      return d.slice(0, 7);
    case "No later than":
      return `by ${d}`;
    default:
      return d;
  }
}

// ─── Coordinates ─────────────────────────────────────────────────────────────

export type LatLng = { latitude: number; longitude: number };

/** Same box the database enforces (the Philippines). */
export function inPhilippines(lat: number, lng: number): boolean {
  return lat >= 4 && lat <= 22 && lng >= 116 && lng <= 127;
}

/**
 * Coordinates from "14.5534, 121.0496" or a Google Maps link. A place link's pin
 * (`!3d<lat>!4d<lng>`) wins over the map centre (`@lat,lng,zoom`). Swapped values are fixed.
 * Empty → null. Unreadable or outside the Philippines → "invalid".
 */
export function parseCoordinates(input: string | null | undefined): LatLng | null | "invalid" {
  const t = (input ?? "").trim();
  if (!t) return null;
  const num = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
  const patterns = [
    new RegExp(String.raw`!3d${num}!4d${num}`),
    new RegExp(String.raw`[?&](?:q|query|ll|destination|center)=${num}(?:,|%2C)\s*${num}`, "i"),
    new RegExp(String.raw`@${num},${num}`),
    new RegExp(String.raw`^${num}\s*[,\s]\s*${num}$`),
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (!m) continue;
    let lat = Number(m[1]);
    let lng = Number(m[2]);
    if (!inPhilippines(lat, lng) && inPhilippines(lng, lat)) [lat, lng] = [lng, lat];
    if (!inPhilippines(lat, lng)) return "invalid";
    return { latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lng * 1e6) / 1e6 };
  }
  return "invalid";
}

// ─── Small helpers ───────────────────────────────────────────────────────────

export function cleanText(v: unknown, max = 300): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

export function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export const VENUE_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "Play Padel Greenfield" → "play-padel-greenfield". */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** Who can play. Residents = condo/village amenity; Guests = resort, hotel or rental guests. */
export const ACCESS_OPTIONS = ["Public", "Members", "Residents", "Guests", "Private", "Unknown"] as const;
/** What the place is (DB check `venues_venue_type_check`). Labels in `venueTypeLabel`. */
export const VENUE_TYPE_OPTIONS = [
  "Club", "Resort", "Multi-sport", "Public court", "Residential", "Rental", "Private home", "Institution",
] as const;
/** Types that point at where people live: the DB keeps only an approximate pin (~1 km) and no place or booking link. */
export const HOME_VENUE_TYPES = ["Residential", "Rental", "Private home"] as const;

export function isHomeVenueType(type: string | null | undefined): boolean {
  return !!type && (HOME_VENUE_TYPES as readonly string[]).includes(type);
}
export const COLOR_BASES = ["Published", "From court name", "From photo", "Seen in person"] as const;
export const HISTORY_EVENTS = [
  "Built", "Soft opened", "Opened", "Expanded", "Reduced",
  "Temporarily closed", "Reopened", "Closed", "Renamed", "Relocated",
] as const;

// ─── Venue edits ─────────────────────────────────────────────────────────────

/**
 * Form shape for a venue edit. Dates are partial-date text, location is a
 * "lat, lng" or a Maps link, aliases one per line. Only keys present are changed.
 */
export type VenueForm = Partial<{
  name: string;
  status: string;
  city: string;
  province: string;
  region: string;
  opened: string;
  closed: string;
  venue_type: string;
  access: string;
  operator: string;
  aliases: string;
  booking_url: string;
  location: string;
  google_place_id: string;
  source_1: string;
  source_2: string;
  last_checked: string;
  notes: string;
  /** Club this venue is a site of ("" = a club itself). */
  parent_venue_id: string;
  site_label: string;
}>;

/**
 * Fields a community suggestion may propose (no internal notes, sources or ids). No booking
 * link: the league is independent of the clubs and the site doesn't show one.
 */
export const SUGGESTABLE_FIELDS = [
  "status", "city", "province", "region", "opened", "closed",
  "venue_type", "access", "operator", "location",
] as const satisfies readonly (keyof VenueForm)[];
export type SuggestableField = (typeof SUGGESTABLE_FIELDS)[number];

export const FIELD_LABELS: Record<keyof VenueForm, string> = {
  name: "Name", status: "Status", city: "City", province: "Province", region: "Region",
  opened: "Opened", closed: "Closed", venue_type: "Type", access: "Access", operator: "Operator",
  aliases: "Also known as", booking_url: "Booking link", location: "Location",
  google_place_id: "Google place id", source_1: "Source 1", source_2: "Source 2",
  last_checked: "Last checked", notes: "Internal notes",
  parent_venue_id: "Site of", site_label: "Site name",
};

/** DB columns for a venue update. */
export type VenuePatch = Partial<{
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
  aliases: string[];
  booking_url: string | null;
  latitude: number | null;
  longitude: number | null;
  google_place_id: string | null;
  source_1: string | null;
  source_2: string | null;
  last_checked: string | null;
  notes: string | null;
  parent_venue_id: string | null;
  site_label: string | null;
}>;

export type Validated<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** The current values of a venue as form text (for prefilling editors and diffs). */
export function venueToForm(v: {
  name: string; status: string; city: string | null; province: string | null; region: string | null;
  opened_on: string | null; opened_precision: DatePrecision | null; closed_on: string | null;
  closed_precision: DatePrecision | null; venue_type: string | null; access: string | null;
  operator: string | null; aliases: string[] | null; booking_url: string | null;
  latitude: number | null; longitude: number | null; google_place_id: string | null;
  source_1: string | null; source_2: string | null; last_checked: string | null; notes?: string | null;
  parent_venue_id?: string | null; site_label?: string | null;
}): Required<VenueForm> {
  return {
    name: v.name,
    status: v.status,
    city: v.city ?? "",
    province: v.province ?? "",
    region: v.region ?? "",
    opened: partialDateText(v.opened_on, v.opened_precision),
    closed: partialDateText(v.closed_on, v.closed_precision),
    venue_type: v.venue_type ?? "",
    access: v.access ?? "",
    operator: v.operator ?? "",
    aliases: (v.aliases ?? []).join("\n"),
    booking_url: v.booking_url ?? "",
    location: v.latitude != null && v.longitude != null ? `${Number(v.latitude)}, ${Number(v.longitude)}` : "",
    google_place_id: v.google_place_id ?? "",
    source_1: v.source_1 ?? "",
    source_2: v.source_2 ?? "",
    last_checked: v.last_checked ?? "",
    notes: v.notes ?? "",
    parent_venue_id: v.parent_venue_id ?? "",
    site_label: v.site_label ?? "",
  };
}

/** Validate a (partial) venue form into DB columns. Keys not present are left alone. */
export function validateVenueForm(form: Record<string, unknown>, opts: { requireName?: boolean } = {}): Validated<VenuePatch> {
  const errors: Record<string, string> = {};
  const out: VenuePatch = {};
  const text = (k: keyof VenueForm, max = 200) => (has(form, k) ? cleanText(form[k], max) : undefined);

  if (has(form, "name") || opts.requireName) {
    const name = text("name");
    if (!name) errors.name = "Enter a name.";
    else out.name = name;
  }
  if (has(form, "status")) {
    const s = text("status") as VenueStatus | null;
    if (!s || !VENUE_STATUSES.includes(s)) errors.status = "Choose a status.";
    else out.status = s;
  }
  for (const k of ["city", "province", "region", "operator", "google_place_id"] as const) {
    if (has(form, k)) out[k] = text(k);
  }
  if (has(form, "venue_type")) {
    const t = text("venue_type");
    if (t && !(VENUE_TYPE_OPTIONS as readonly string[]).includes(t)) errors.venue_type = "Choose a type.";
    else out.venue_type = t;
  }
  if (has(form, "access")) {
    const a = text("access");
    if (a && !(ACCESS_OPTIONS as readonly string[]).includes(a)) errors.access = "Choose who can play.";
    else out.access = a;
  }
  for (const [k, on, prec] of [["opened", "opened_on", "opened_precision"], ["closed", "closed_on", "closed_precision"]] as const) {
    if (!has(form, k)) continue;
    const p = parsePartialDate(typeof form[k] === "string" ? (form[k] as string) : "");
    if (p === "invalid") errors[k] = "Use 2025, 2025-07, 2025-07-14 or by 2025-07-14.";
    else {
      out[on] = p?.date ?? null;
      out[prec] = p?.precision ?? null;
    }
  }
  if (has(form, "aliases")) {
    const raw = Array.isArray(form.aliases) ? form.aliases.join("\n") : String(form.aliases ?? "");
    out.aliases = [...new Set(raw.split(/\n/).map((a) => cleanText(a)).filter((a): a is string => !!a))];
  }
  for (const k of ["booking_url", "source_1", "source_2"] as const) {
    if (!has(form, k)) continue;
    const v = text(k, 1000);
    // Sources may be plain text ("Seen in person"); the booking link must be a URL.
    if (v && k === "booking_url" && !isHttpUrl(v)) errors[k] = "Enter a full link starting with https://";
    else out[k] = v;
  }
  if (has(form, "location")) {
    const c = parseCoordinates(typeof form.location === "string" ? form.location : "");
    if (c === "invalid") errors.location = "Paste a Google Maps link or “lat, lng” inside the Philippines.";
    else {
      out.latitude = c?.latitude ?? null;
      out.longitude = c?.longitude ?? null;
    }
  }
  if (has(form, "last_checked")) {
    const p = parsePartialDate(typeof form.last_checked === "string" ? form.last_checked : "");
    if (p === "invalid" || (p && p.precision !== "Exact")) errors.last_checked = "Use a full date, e.g. 2026-12-24.";
    else out.last_checked = p?.date ?? null;
  }
  if (has(form, "notes")) out.notes = cleanText(form.notes, 4000);
  if (has(form, "parent_venue_id")) {
    const p = text("parent_venue_id");
    if (p && !VENUE_ID_RE.test(p)) errors.parent_venue_id = "Choose a club.";
    else out.parent_venue_id = p;
  }
  if (has(form, "site_label")) {
    const l = text("site_label", 40);
    out.site_label = l;
  }

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out };
}

// ─── Courts ──────────────────────────────────────────────────────────────────

export type CourtForm = {
  court_id?: string | null;
  court_label?: string;
  surface_color?: string;
  color_basis?: string;
  cover?: string;
  glass?: string;
  status?: string;
  added?: string;
  removed?: string;
  notes?: string;
};

export type CourtPatch = {
  court_id: string | null;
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
  notes: string | null;
};

/** Validate a full court list for one venue. Errors are keyed "index.field". */
export function validateCourts(list: unknown): Validated<CourtPatch[]> {
  if (!Array.isArray(list)) return { ok: false, errors: { courts: "Expected a list of courts." } };
  if (list.length > 60) return { ok: false, errors: { courts: "At most 60 courts per venue." } };
  const errors: Record<string, string> = {};
  const out: CourtPatch[] = list.map((raw, i) => {
    const c = (raw ?? {}) as CourtForm;
    const color = cleanText(c.surface_color) as SurfaceColor | null;
    if (color && !SURFACE_COLORS.includes(color)) errors[`${i}.surface_color`] = "Unknown colour.";
    const basis = cleanText(c.color_basis);
    if (basis && !(COLOR_BASES as readonly string[]).includes(basis)) errors[`${i}.color_basis`] = "Unknown basis.";
    if (basis && !color) errors[`${i}.color_basis`] = "Pick a colour first.";
    const cover = cleanText(c.cover) as Cover | null;
    if (cover && !COVERS.includes(cover)) errors[`${i}.cover`] = "Unknown cover.";
    const status = (cleanText(c.status) ?? "Open") as VenueStatus;
    if (!VENUE_STATUSES.includes(status)) errors[`${i}.status`] = "Unknown status.";
    const added = parsePartialDate(c.added);
    if (added === "invalid") errors[`${i}.added`] = "Bad date.";
    const removed = parsePartialDate(c.removed);
    if (removed === "invalid") errors[`${i}.removed`] = "Bad date.";
    const id = cleanText(c.court_id);
    return {
      court_id: id,
      court_label: cleanText(c.court_label, 100),
      surface_color: color,
      color_basis: color ? basis : null,
      cover,
      glass: cleanText(c.glass, 100),
      status,
      added_on: added && added !== "invalid" ? added.date : null,
      added_precision: added && added !== "invalid" ? added.precision : null,
      removed_on: removed && removed !== "invalid" ? removed.date : null,
      removed_precision: removed && removed !== "invalid" ? removed.precision : null,
      notes: cleanText(c.notes, 2000),
    };
  });
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out };
}

/** Ids for new courts: "<venue>-<n>", skipping ids already taken. */
export function assignCourtIds(venueId: string, courts: CourtPatch[], taken: Iterable<string>): string[] {
  const used = new Set(taken);
  for (const c of courts) if (c.court_id) used.add(c.court_id);
  let n = 1;
  return courts.map((c) => {
    if (c.court_id) return c.court_id;
    while (used.has(`${venueId}-${n}`)) n += 1;
    const id = `${venueId}-${n}`;
    used.add(id);
    return id;
  });
}

// ─── Courts follow their club ────────────────────────────────────────────────

/**
 * The court statuses a club's status change implies. Closing a club closes every court still
 * standing; any other change moves the courts that matched the club's old status (Unconfirmed →
 * Open confirms them; Closed → Open reopens them). Courts with a status of their own are left
 * alone. Returns the new status for each court that changes, by index.
 */
export function courtsFollowingVenue(
  previous: string,
  next: string,
  courts: readonly { status: string }[],
): Map<number, VenueStatus> {
  const out = new Map<number, VenueStatus>();
  if (previous === next || !VENUE_STATUSES.includes(next as VenueStatus)) return out;
  courts.forEach((c, i) => {
    if (c.status === next) return;
    if (next === "Closed" || c.status === previous) out.set(i, next as VenueStatus);
  });
  return out;
}
