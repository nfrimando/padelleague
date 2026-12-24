// The court map as a wiki: signed-in users add and edit clubs live; an admin can verify a club,
// which locks it for the community. Pure helpers shared by the forms and the API routes.
import { CONTACT_EMAIL } from "@/lib/siteConfig";
import { SUGGESTABLE_FIELDS, validateVenueForm, type Validated, type VenueForm, type VenuePatch } from "./inputs";

/** Fields anyone signed in may edit on an unverified club. No ids, sites, sources or notes. */
export const COMMUNITY_FIELDS = ["name", ...SUGGESTABLE_FIELDS] as const satisfies readonly (keyof VenueForm)[];
export type CommunityField = (typeof COMMUNITY_FIELDS)[number];

export const COMMUNITY_LIMITS = {
  /** Seconds a person needs at least to fill a form. Faster = likely a bot. */
  minFillSeconds: 2,
  editsPerUserPerHour: 30,
  newClubsPerUserPerDay: 5,
  globalEditsPerHour: 200,
  maxCourts: 40,
};

/** Keep only community-editable keys, as strings. */
export function pickCommunityFields(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if ((COMMUNITY_FIELDS as readonly string[]).includes(k) && typeof v === "string") out[k] = v.slice(0, 1000);
  }
  return out;
}

/** A community edit of an existing club: only allowed fields; the name can't be cleared. */
export function validateCommunityEdit(raw: unknown): Validated<VenuePatch> {
  return validateVenueForm(pickCommunityFields(raw));
}

/**
 * A new club from the community: name and location are required, everything else optional.
 * Status defaults to Open and access to Unknown.
 */
export function validateNewClub(raw: unknown): Validated<VenuePatch> {
  const form = pickCommunityFields(raw);
  const errors: Record<string, string> = {};
  if (!form.name?.trim()) errors.name = "Enter the club's name.";
  if (!form.location?.trim()) errors.location = "Paste the club's Google Maps link or its coordinates.";
  const v = validateVenueForm({ status: "Open", access: "Unknown", ...dropEmpty(form) }, { requireName: true });
  if (!v.ok) Object.assign(errors, v.errors);
  if (Object.keys(errors).length) return { ok: false, errors };
  return v;
}

function dropEmpty(form: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== ""));
}

/** Court count for a new club: 0–40, anything else is 0. */
export function courtCount(raw: unknown): number {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) ? Math.max(0, Math.min(COMMUNITY_LIMITS.maxCourts, n)) : 0;
}

/** The mailto link for changing a verified club. */
export function mailtoChange(venue: { name: string; venue_id: string }, siteUrl = "https://www.padelph.org"): string {
  const subject = `Change to ${venue.name} (verified club)`;
  const body = `Club: ${venue.name}\nPage: ${siteUrl}/courts/${venue.venue_id}\n\nWhat should change:\n\n\nSource (link or how you know):\n`;
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const VERIFIED_TOOLTIP = "Checked by the league. It's locked to keep it accurate: email us to change something.";

// ─── Duplicate hints ─────────────────────────────────────────────────────────

const STOP = new Set(["padel", "club", "court", "courts", "the", "and", "of", "ph", "sports", "center", "centre"]);

function words(s: string): string[] {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** Metres between two points (haversine). */
export function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type DuplicateCandidate = {
  venue_id: string;
  name: string;
  aliases?: string[];
  /** Every pin of the club (itself and its sites). */
  pins: { latitude: number; longitude: number }[];
};

/**
 * Existing clubs that look like the one being added: a shared distinctive word in the name
 * (ignoring "padel", "club"…) or a pin within `radius` metres. Closest/most similar first, at most 3.
 */
export function findDuplicates(
  name: string,
  at: { latitude: number; longitude: number } | null,
  clubs: DuplicateCandidate[],
  radius = 300,
): { venue_id: string; name: string; reason: "name" | "nearby"; meters: number | null }[] {
  const mine = new Set(words(name));
  const out: { venue_id: string; name: string; reason: "name" | "nearby"; meters: number | null; score: number }[] = [];
  for (const c of clubs) {
    const meters = at && c.pins.length ? Math.min(...c.pins.map((p) => distanceMeters(at, p))) : null;
    const theirs = new Set([c.name, ...(c.aliases ?? [])].flatMap(words));
    const shared = [...mine].filter((w) => theirs.has(w)).length;
    if (meters != null && meters <= radius) out.push({ venue_id: c.venue_id, name: c.name, reason: "nearby", meters: Math.round(meters), score: 10 - meters / 100 });
    else if (shared > 0 && mine.size > 0) out.push({ venue_id: c.venue_id, name: c.name, reason: "name", meters: meters != null ? Math.round(meters) : null, score: shared / mine.size });
  }
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((d) => ({ venue_id: d.venue_id, name: d.name, reason: d.reason, meters: d.meters }));
}

// ─── Revisions as readable rows ──────────────────────────────────────────────

const COLUMN_LABELS: Record<string, string> = {
  name: "Name", status: "Status", city: "City", province: "Province", region: "Region",
  venue_type: "Type", access: "Access", operator: "Operator", aliases: "Also known as",
  booking_url: "Booking link", google_place_id: "Google place id", source_1: "Source 1", source_2: "Source 2",
  last_checked: "Last checked", notes: "Internal notes", parent_venue_id: "Site of", site_label: "Site name",
  courts: "Courts",
};

type Row = Record<string, unknown> | null | undefined;

function show(v: unknown): string {
  if (v == null || v === "") return "";
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
}

function dateText(date: unknown, precision: unknown): string {
  if (!date) return "";
  const d = String(date).slice(0, 10);
  if (precision === "Year") return d.slice(0, 4);
  if (precision === "Month") return d.slice(0, 7);
  if (precision === "No later than") return `by ${d}`;
  return d;
}

/** [label, before, after] for each changed field of a venue revision (dates and coordinates folded). */
export function describeVenueChange(before: Row, after: Row): [string, string, string][] {
  const b = before ?? {};
  const a = after ?? {};
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const out: [string, string, string][] = [];
  const done = new Set<string>();
  for (const k of keys) {
    if (done.has(k)) continue;
    if (k === "latitude" || k === "longitude") {
      done.add("latitude").add("longitude");
      const pin = (r: Record<string, unknown>) => (r.latitude != null && r.longitude != null ? `${Number(r.latitude)}, ${Number(r.longitude)}` : "");
      out.push(["Location", pin({ ...b }), pin({ ...b, ...a })]);
      continue;
    }
    const m = k.match(/^(opened|closed)_(on|precision)$/);
    if (m) {
      done.add(`${m[1]}_on`).add(`${m[1]}_precision`);
      const merged = { ...b, ...a };
      out.push([m[1] === "opened" ? "Opened" : "Closed", dateText(b[`${m[1]}_on`], b[`${m[1]}_precision`]), dateText(merged[`${m[1]}_on`], merged[`${m[1]}_precision`])]);
      continue;
    }
    done.add(k);
    out.push([COLUMN_LABELS[k] ?? k, show(b[k]), show(a[k])]);
  }
  return out;
}

type CourtLike = { court_id?: string; court_label?: string | null; surface_color?: string | null; cover?: string | null; status?: string | null };

/** One line per court list: "3 courts: Court 1 (Blue, Indoor), …". */
export function describeCourts(list: unknown): string {
  if (!Array.isArray(list)) return "";
  if (list.length === 0) return "No courts";
  const parts = (list as CourtLike[]).map((c) => {
    const bits = [c.surface_color, c.cover, c.status && c.status !== "Open" ? c.status : null].filter(Boolean);
    return `${c.court_label || c.court_id || "Court"}${bits.length ? ` (${bits.join(", ")})` : ""}`;
  });
  return `${list.length} court${list.length === 1 ? "" : "s"}: ${parts.join(", ")}`;
}
