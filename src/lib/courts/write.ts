import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VENUE_PHOTOS_BUCKET } from "./photos";
import { assignCourtIds, type CourtPatch, type VenuePatch } from "./inputs";
import type { VenueStatus } from "./types";

// Venue and court writes shared by Admin › Courts and the community (wiki) routes. Every live
// edit is logged in venue_revisions so an admin can undo it.

type Db = SupabaseClient;
type Fail = { ok: false; status: number; error: string; errors?: Record<string, string> };

/** Every court column, internal notes included (revisions are server-only). */
export const COURT_SNAPSHOT_COLS =
  "court_id,court_label,surface_color,color_basis,cover,glass,status,added_on,added_precision,removed_on,removed_precision,notes";

export type RevisionKind = "create" | "edit" | "courts";

/** Store one live edit. Failure never blocks the edit itself; it's logged. */
export async function logRevision(
  db: Db,
  r: { venueId: string; userId: string | null; isAdmin: boolean; kind: RevisionKind; before: unknown; after: unknown },
): Promise<number | null> {
  const { data, error } = await db
    .from("venue_revisions")
    .insert({ venue_id: r.venueId, user_id: r.userId, is_admin: r.isAdmin, kind: r.kind, before: r.before, after: r.after })
    .select("id")
    .single();
  if (error) {
    console.error("[courts] log revision:", error);
    return null;
  }
  return Number(data.id);
}

/** Equal as stored values. Numeric columns may come back as strings ("14.553400"). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === "number" || typeof b === "number") {
    if (a == null || b == null) return a == null && b == null;
    return Number(a) === Number(b);
  }
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** The keys of `patch` whose value differs from `current`, as before/after objects. */
export function diffPatch(current: Record<string, unknown>, patch: VenuePatch): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (sameValue(current[k], v)) continue;
    before[k] = current[k] ?? null;
    after[k] = v ?? null;
  }
  return { before, after };
}

/** Today's month (Asia/Manila) as the 1st, for rename records. */
function thisMonth(): string {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return `${now.toISOString().slice(0, 7)}-01`;
}

/** Keep the old name in venue_names and log a Renamed event. */
export async function recordRename(db: Db, venueId: string, oldName: string, newName: string, via: string): Promise<void> {
  const month = thisMonth();
  const { error: nameError } = await db.from("venue_names").insert({
    venue_id: venueId, name: oldName, used_until: month, used_until_precision: "Month",
  });
  if (nameError) console.error("[courts] record old name:", nameError);
  const { error: histError } = await db.from("venue_status_history").insert({
    venue_id: venueId, event: "Renamed", event_date: month, date_precision: "Month",
    detail: `${oldName} → ${newName} (${via})`,
  });
  if (histError) console.error("[courts] rename history:", histError);
}

/**
 * Update a venue's columns, log the revision and keep rename history.
 * Returns the number of fields that actually changed.
 */
export async function updateVenue(
  db: Db,
  venueId: string,
  patch: VenuePatch,
  who: { userId: string | null; isAdmin: boolean; recordRename?: boolean; via: string },
): Promise<{ ok: true; changed: number; revisionId: number | null; before: Record<string, unknown>; after: Record<string, unknown> } | Fail> {
  const cols = Object.keys(patch);
  if (cols.length === 0) return { ok: true, changed: 0, revisionId: null, before: {}, after: {} };
  const { data: current, error: readError } = await db.from("venues").select(["name", ...cols].join(",")).eq("venue_id", venueId).maybeSingle();
  if (readError) return { ok: false, status: 500, error: readError.message };
  if (!current) return { ok: false, status: 404, error: "Venue not found." };
  const cur = current as unknown as Record<string, unknown>;
  const { before, after } = diffPatch(cur, patch);
  if (Object.keys(after).length === 0) return { ok: true, changed: 0, revisionId: null, before, after };

  const { error } = await db.from("venues").update(after).eq("venue_id", venueId);
  if (error) return { ok: false, status: 500, error: error.message };

  if (typeof after.name === "string" && after.name !== cur.name && who.recordRename !== false) {
    await recordRename(db, venueId, String(cur.name), after.name, who.via);
  }
  const revisionId = await logRevision(db, { venueId, userId: who.userId, isAdmin: who.isAdmin, kind: "edit", before, after });
  return { ok: true, changed: Object.keys(after).length, revisionId, before, after };
}

export type CourtSnapshot = Omit<CourtPatch, "court_id"> & { court_id: string };

/**
 * Replace a venue's court list. Rows keep their court_id; new rows get "<venue>-<n>"; courts
 * missing from the list are deleted. With `keepNotes`, existing courts keep their internal notes
 * (community edits can't see or change them).
 */
export async function saveCourtList(
  db: Db,
  venueId: string,
  courts: CourtPatch[],
  opts: { keepNotes: boolean },
): Promise<{ ok: true; saved: number; removed: number; before: CourtSnapshot[]; after: CourtSnapshot[] } | Fail> {
  const [{ data: venue }, { data: allIds, error: idsError }, { data: mineRows, error: mineError }] = await Promise.all([
    db.from("venues").select("venue_id").eq("venue_id", venueId).maybeSingle(),
    db.from("courts").select("court_id,venue_id").range(0, 9999),
    db.from("courts").select(COURT_SNAPSHOT_COLS).eq("venue_id", venueId).order("court_id"),
  ]);
  if (!venue) return { ok: false, status: 404, error: "Venue not found." };
  if (idsError || mineError) return { ok: false, status: 500, error: (idsError ?? mineError)!.message };

  const before = (mineRows ?? []) as unknown as CourtSnapshot[];
  const rows = (allIds ?? []) as { court_id: string; venue_id: string }[];
  const mine = new Set(before.map((r) => r.court_id));
  const foreign = courts.find((c) => c.court_id && !mine.has(c.court_id) && rows.some((r) => r.court_id === c.court_id));
  if (foreign) return { ok: false, status: 400, error: `Court ${foreign.court_id} belongs to another venue.` };

  const notesOf = new Map(before.map((r) => [r.court_id, r.notes]));
  const ids = assignCourtIds(venueId, courts, rows.map((r) => r.court_id));
  const after: CourtSnapshot[] = courts.map((c, i) => ({
    ...c,
    court_id: ids[i],
    notes: opts.keepNotes ? (notesOf.get(ids[i]) ?? null) : c.notes,
  }));
  const removed = [...mine].filter((id) => !ids.includes(id));

  if (after.length) {
    const { error } = await db.from("courts").upsert(after.map((c) => ({ ...c, venue_id: venueId })), { onConflict: "court_id" });
    if (error) return { ok: false, status: 500, error: error.message };
  }
  if (removed.length) {
    const { error } = await db.from("courts").delete().in("court_id", removed);
    if (error) return { ok: false, status: 500, error: error.message };
  }
  return { ok: true, saved: after.length, removed: removed.length, before, after };
}

/**
 * Set the status of some of a venue's courts (when they follow their club's status change).
 * Other courts and fields are untouched. Unknown court ids are refused.
 */
export async function setCourtStatuses(
  db: Db,
  venueId: string,
  statuses: Record<string, VenueStatus>,
): Promise<{ ok: true; before: CourtSnapshot[]; after: CourtSnapshot[] } | Fail> {
  const { data, error } = await db.from("courts").select(COURT_SNAPSHOT_COLS).eq("venue_id", venueId).order("court_id");
  if (error) return { ok: false, status: 500, error: error.message };
  const before = (data ?? []) as unknown as CourtSnapshot[];
  const unknown = Object.keys(statuses).find((id) => !before.some((c) => c.court_id === id));
  if (unknown) return { ok: false, status: 400, error: `Court ${unknown} isn't at this venue.` };
  const after = before.map((c) => (statuses[c.court_id] ? { ...c, status: statuses[c.court_id] } : c));
  for (const c of after) {
    if (c.status === before.find((b) => b.court_id === c.court_id)?.status) continue;
    const { error: upError } = await db.from("courts").update({ status: c.status }).eq("court_id", c.court_id);
    if (upError) return { ok: false, status: 500, error: upError.message };
  }
  return { ok: true, before, after };
}

/** True when the two court lists are the same (order-insensitive by court_id). */
export function sameCourts(a: CourtSnapshot[], b: CourtSnapshot[]): boolean {
  const cols = COURT_SNAPSHOT_COLS.split(",") as (keyof CourtSnapshot)[];
  const key = (l: CourtSnapshot[]) =>
    JSON.stringify(l.slice().sort((x, y) => x.court_id.localeCompare(y.court_id)).map((c) => cols.map((k) => c[k] ?? null)));
  return key(a) === key(b);
}

/**
 * Delete a venue added by mistake. Refused while league matches or sites point at it. Removes
 * its submissions and courts; names, history, photos rows and revisions cascade; photo files last.
 */
export async function deleteVenue(db: Db, venueId: string): Promise<{ ok: true; name: string } | Fail> {
  const { data: venue, error: readError } = await db.from("venues").select("name").eq("venue_id", venueId).maybeSingle();
  if (readError) return { ok: false, status: 500, error: readError.message };
  if (!venue) return { ok: false, status: 404, error: "Venue not found." };

  const [matches, sites, photos] = await Promise.all([
    db.from("matches").select("match_id", { count: "exact", head: true }).eq("venue_id", venueId),
    db.from("venues").select("venue_id", { count: "exact", head: true }).eq("parent_venue_id", venueId),
    db.from("venue_photos").select("storage_path").eq("venue_id", venueId),
  ]);
  const err = matches.error ?? sites.error ?? photos.error;
  if (err) return { ok: false, status: 500, error: err.message };

  const matchCount = matches.count ?? 0;
  if (matchCount > 0) {
    return {
      ok: false,
      status: 409,
      error: `${matchCount} league match${matchCount === 1 ? " is" : "es are"} linked to ${venue.name}. Mark it Closed instead, or relink those matches first.`,
    };
  }
  if ((sites.count ?? 0) > 0) return { ok: false, status: 409, error: `${venue.name} has sites. Delete them or move them to another club first.` };

  const { error: subError } = await db.from("venue_submissions").delete().eq("venue_id", venueId);
  if (subError) return { ok: false, status: 500, error: subError.message };
  const { error: courtsError } = await db.from("courts").delete().eq("venue_id", venueId);
  if (courtsError) return { ok: false, status: 500, error: courtsError.message };
  const { error } = await db.from("venues").delete().eq("venue_id", venueId);
  if (error) return { ok: false, status: 500, error: error.message };

  const paths = (photos.data ?? []).map((p) => p.storage_path as string).filter(Boolean);
  if (paths.length) {
    const { error: rmError } = await db.storage.from(VENUE_PHOTOS_BUCKET).remove(paths);
    if (rmError) console.error("[courts] remove venue photo files:", rmError);
  }
  return { ok: true, name: String(venue.name) };
}

/** A free venue id from the name: the slug, then slug-2, slug-3… */
export async function freeVenueId(db: Db, base: string): Promise<string | null> {
  if (!base) return null;
  const { data, error } = await db.from("venues").select("venue_id").like("venue_id", `${base}%`).range(0, 999);
  if (error) return null;
  const taken = new Set((data ?? []).map((r) => r.venue_id as string));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  return null;
}
