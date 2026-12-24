"use client";

import { useMemo, useState } from "react";
import { Check, ExternalLink, Plus, Trash2 } from "lucide-react";
import {
  ACCESS_OPTIONS, COLOR_BASES, HISTORY_EVENTS, VENUE_TYPE_OPTIONS,
  parseCoordinates, parsePartialDate, partialDateText, slugify, venueToForm, type VenueForm,
} from "@/lib/courts/inputs";
import { formatPartialDate } from "@/lib/courts/dates";
import { COVERS, SURFACE_COLORS, VENUE_STATUSES } from "@/lib/courts/types";
import {
  AdminApiError, btnCls, cardCls, courtsAdmin, inputCls, labelCls, primaryBtnCls,
  type AdminCourt, type CourtsAdminData,
} from "./api";

type FormState = Required<VenueForm>;
type CourtRow = {
  court_id: string | null;
  court_label: string;
  surface_color: string;
  color_basis: string;
  cover: string;
  glass: string;
  status: string;
  added: string;
  removed: string;
  notes: string;
};

const EMPTY_FORM: FormState = venueToForm({
  name: "", status: "Open", city: null, province: null, region: null, opened_on: null, opened_precision: null,
  closed_on: null, closed_precision: null, venue_type: null, access: null, operator: null, aliases: [],
  booking_url: null, latitude: null, longitude: null, google_place_id: null, source_1: null, source_2: null,
  last_checked: null, notes: null, parent_venue_id: null, site_label: null,
});

function toRow(c: AdminCourt): CourtRow {
  return {
    court_id: c.court_id,
    court_label: c.court_label ?? "",
    surface_color: c.surface_color ?? "",
    color_basis: c.color_basis ?? "",
    cover: c.cover ?? "",
    glass: c.glass ?? "",
    status: c.status,
    added: partialDateText(c.added_on, c.added_precision),
    removed: partialDateText(c.removed_on, c.removed_precision),
    notes: c.notes ?? "",
  };
}

function today(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Edit one venue: details, location (paste a Maps link), courts and history. */
export default function VenueEditor({
  venueId,
  data,
  onSaved,
  onDeleted,
}: {
  venueId: string | null;
  data: CourtsAdminData;
  onSaved: (venueId: string | null) => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const venue = venueId ? data.venues.find((v) => v.venue_id === venueId) ?? null : null;
  const initial = useMemo(() => (venue ? venueToForm(venue) : EMPTY_FORM), [venue]);
  const [form, setForm] = useState<FormState>(initial);
  const [newId, setNewId] = useState("");
  const [newCourts, setNewCourts] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const changed = (Object.keys(form) as (keyof FormState)[]).filter((k) => form[k] !== initial[k]);
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const coords = parseCoordinates(form.location);
  // Clubs this venue can be a site of: top-level venues other than itself, and only if it has no sites.
  const hasSites = !!venue && data.venues.some((v) => v.parent_venue_id === venue.venue_id);
  const parentOptions = useMemo(
    () => data.venues.filter((v) => !v.parent_venue_id && v.venue_id !== venueId).sort((a, b) => a.name.localeCompare(b.name)),
    [data.venues, venueId],
  );
  const regions = useMemo(
    () => [...new Set(data.venues.map((v) => v.region).filter((r): r is string => !!r))].sort(),
    [data.venues],
  );

  if (venueId && !venue) return <p className="text-sm text-slate-400">Venue not found.</p>;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      if (!venue) {
        const res = await courtsAdmin<{ venue_id: string }>("/venues", "POST", {
          venue_id: newId.trim() || undefined,
          form: Object.fromEntries(changed.map((k) => [k, form[k]])),
          courts: Number(newCourts) || 0,
        });
        setErrors({});
        await onSaved(res.venue_id);
        return;
      }
      await courtsAdmin(`/venues/${venue.venue_id}`, "PATCH", {
        form: Object.fromEntries(changed.map((k) => [k, form[k]])),
      });
      setErrors({});
      setMsg({ ok: true, text: "Saved." });
      await onSaved(venue.venue_id);
    } catch (e) {
      if (e instanceof AdminApiError) setErrors(e.errors);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  const field = (k: keyof FormState, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={labelCls} htmlFor={`venue-${k}`}>{label}</label>
      <input id={`venue-${k}`} value={form[k]} onChange={set(k)} className={inputCls} {...props} />
      {errors[k] && <p className="mt-1 text-xs text-rose-400">{errors[k]}</p>}
    </div>
  );
  const datalistField = (k: keyof FormState, label: string, options: readonly string[]) => (
    <div>
      <label className={labelCls} htmlFor={`venue-${k}`}>{label}</label>
      <input id={`venue-${k}`} value={form[k]} onChange={set(k)} list={`venue-${k}-options`} className={inputCls} />
      <datalist id={`venue-${k}-options`}>{options.map((o) => <option key={o} value={o} />)}</datalist>
      {errors[k] && <p className="mt-1 text-xs text-rose-400">{errors[k]}</p>}
    </div>
  );
  const dateHint = (k: "opened" | "closed" | "last_checked") => {
    const p = parsePartialDate(form[k]);
    if (!form[k].trim()) return "Unknown";
    if (p === "invalid" || !p) return "Use 2025, 2025-07, 2025-07-14 or by 2025-07-14";
    return `Shown as “${formatPartialDate(p.date, p.precision)}”`;
  };

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-bold text-white">{venue ? venue.name : "New venue"}</h3>
          {venue && <span className="font-mono text-xs text-slate-500">{venue.venue_id}</span>}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {field("name", "Name")}
          {!venue && (
            <div>
              <label className={labelCls} htmlFor="venue-new-id">Id (permanent, in the URL)</label>
              <input id="venue-new-id" value={newId} onChange={(e) => setNewId(e.target.value)}
                placeholder={slugify(form.name) || "auto from name"} className={`${inputCls} font-mono`} />
              {errors.venue_id && <p className="mt-1 text-xs text-rose-400">{errors.venue_id}</p>}
            </div>
          )}
          <div>
            <label className={labelCls} htmlFor="venue-status">Status</label>
            <select id="venue-status" value={form.status} onChange={set("status")} className={inputCls}>
              {VENUE_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          {field("city", "City")}
          {field("province", "Province")}
          {datalistField("region", "Region", regions)}
          {datalistField("venue_type", "Type", VENUE_TYPE_OPTIONS)}
          <div>
            <label className={labelCls} htmlFor="venue-access">Access</label>
            <select id="venue-access" value={form.access} onChange={set("access")} className={inputCls}>
              <option value="">—</option>
              {ACCESS_OPTIONS.map((a) => <option key={a}>{a}</option>)}
            </select>
          </div>
          {field("operator", "Operator")}
          <div>
            <label className={labelCls} htmlFor="venue-parent_venue_id">Site of (same club, other location)</label>
            <select id="venue-parent_venue_id" value={form.parent_venue_id} onChange={set("parent_venue_id")}
              disabled={hasSites} className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-60`}>
              <option value="">— Its own club —</option>
              {parentOptions.map((p) => <option key={p.venue_id} value={p.venue_id}>{p.name}</option>)}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              {hasSites ? "This club has sites, so it can't be a site itself." : "A site keeps its own pin, courts and matches; the public page shows one club."}
            </p>
            {errors.parent_venue_id && <p className="mt-1 text-xs text-rose-400">{errors.parent_venue_id}</p>}
          </div>
          <div>
            {field("site_label", "Site name", { placeholder: "e.g. Pavilion", maxLength: 40 })}
            <p className="mt-1 text-[11px] text-slate-500">Shown on the map and club page when the club has more than one location.</p>
          </div>
          <div>
            {field("opened", "Opened", { placeholder: "2025-07" })}
            <p className="mt-1 text-[11px] text-slate-500">{dateHint("opened")}</p>
          </div>
          <div>
            {field("closed", "Closed", { placeholder: "blank = still open / unknown" })}
            <p className="mt-1 text-[11px] text-slate-500">{dateHint("closed")}</p>
          </div>
          <div>
            {field("last_checked", "Last checked", { placeholder: "2026-12-24" })}
            <button type="button" onClick={() => setForm((f) => ({ ...f, last_checked: today() }))}
              className="mt-1 text-[11px] text-[#00C8DC] hover:underline">Set to today</button>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
          <label className={labelCls} htmlFor="venue-location">Location: paste a Google Maps link or “lat, lng”</label>
          <input id="venue-location" value={form.location} onChange={set("location")}
            placeholder="https://www.google.com/maps/place/…  or  14.5534, 121.0496" className={inputCls} />
          <p className="mt-1.5 text-xs">
            {!form.location.trim() ? (
              <span className="text-amber-400/80">No location: the venue isn&apos;t on the map.</span>
            ) : coords === "invalid" || !coords ? (
              <span className="text-rose-400">
                Can&apos;t read coordinates. Short links (maps.app.goo.gl) don&apos;t contain them: open the link, then copy the full address-bar URL, or right-click the pin and copy the numbers.
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-emerald-400">
                <Check className="h-3.5 w-3.5" /> {coords.latitude}, {coords.longitude}
                <a href={`https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-[#00C8DC]">
                  check on Maps <ExternalLink className="h-3 w-3" />
                </a>
              </span>
            )}
          </p>
          {errors.location && <p className="mt-1 text-xs text-rose-400">{errors.location}</p>}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field("booking_url", "Booking link", { placeholder: "https://playtomic.com/clubs/…" })}
          {field("google_place_id", "Google place id")}
          {field("source_1", "Source 1")}
          {field("source_2", "Source 2")}
          <div>
            <label className={labelCls} htmlFor="venue-aliases">Also known as (one per line; match labels too)</label>
            <textarea id="venue-aliases" rows={3} value={form.aliases} onChange={set("aliases")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="venue-notes">Internal notes (never public)</label>
            <textarea id="venue-notes" rows={3} value={form.notes} onChange={set("notes")} className={inputCls} />
          </div>
          {!venue && (
            <div>
              <label className={labelCls} htmlFor="venue-new-courts">Number of courts (optional)</label>
              <input id="venue-new-courts" type="number" min={0} max={40} value={newCourts}
                onChange={(e) => setNewCourts(e.target.value)} className={inputCls} />
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void save()} disabled={busy || (!!venue && changed.length === 0)} className={primaryBtnCls}>
            {busy ? "Saving…" : venue ? `Save ${changed.length || ""} change${changed.length === 1 ? "" : "s"}` : "Create venue"}
          </button>
          {venue && changed.length > 0 && (
            <button type="button" onClick={() => setForm(initial)} className="text-xs text-slate-400 hover:text-white">Discard</button>
          )}
          {venue && form.name !== initial.name && (
            <span className="text-xs text-slate-400">The old name is kept as a former name.</span>
          )}
          {msg && <span className={`text-xs ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.text}</span>}
        </div>
      </div>

      {venue && (() => {
        const courtRows = data.courts.filter((c) => c.venue_id === venue.venue_id).map(toRow);
        // Remount after a save so new courts pick up their ids.
        return (
          <CourtsEditor
            key={JSON.stringify(courtRows)}
            venueId={venue.venue_id}
            initial={courtRows}
            onSaved={() => onSaved(venue.venue_id)}
          />
        );
      })()}
      {venue && (
        <HistoryEditor
          venueId={venue.venue_id}
          rows={data.history.filter((h) => h.venue_id === venue.venue_id)}
          onSaved={() => onSaved(venue.venue_id)}
        />
      )}
      {venue && (
        <DeleteVenue
          venueId={venue.venue_id}
          name={venue.name}
          courts={data.courts.filter((c) => c.venue_id === venue.venue_id).length}
          photos={data.photos.filter((p) => p.venue_id === venue.venue_id).length}
          reviews={data.reviews.filter((r) => r.venue_id === venue.venue_id).length}
          hasSites={hasSites}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}

/** For mistakes only (a duplicate, a test). A club that shut down is marked Closed instead. */
function DeleteVenue({
  venueId, name, courts, photos, reviews, hasSites, onDeleted,
}: {
  venueId: string;
  name: string;
  courts: number;
  photos: number;
  reviews: number;
  hasSites: boolean;
  onDeleted: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parts = [
    courts && `${courts} court${courts === 1 ? "" : "s"}`,
    reviews && `${reviews} review${reviews === 1 ? "" : "s"}`,
    photos && `${photos} photo${photos === 1 ? "" : "s"}`,
  ].filter(Boolean);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await courtsAdmin(`/venues/${venueId}`, "DELETE");
      await onDeleted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed.");
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-rose-500/20 p-4">
      <h3 className="text-sm font-semibold text-slate-200">Delete venue</h3>
      <p className="mt-1 text-xs text-slate-400">
        Only for a venue added by mistake. If the club shut down, set Status to Closed instead so its page and history stay.
        {hasSites && " This club has sites, so delete or move them first."}
      </p>
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} disabled={hasSites}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40">
          <Trash2 className="h-3.5 w-3.5" /> Delete {name}…
        </button>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-rose-200">
            This deletes {name}{parts.length ? ` with its ${parts.join(", ")}` : ""}, its history and former names. It can&apos;t be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void remove()} disabled={busy}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Deleting…" : "Delete for good"}
            </button>
            <button type="button" onClick={() => { setConfirming(false); setError(null); }} disabled={busy}
              className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white disabled:cursor-not-allowed">
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
    </div>
  );
}

function CourtsEditor({ venueId, initial, onSaved }: { venueId: string; initial: CourtRow[]; onSaved: () => Promise<void> }) {
  const [rows, setRows] = useState<CourtRow[]>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);

  const blank = (n: number): CourtRow => ({
    court_id: null, court_label: `Court ${n}`, surface_color: "", color_basis: "", cover: "", glass: "",
    status: "Open", added: "", removed: "", notes: "",
  });
  const update = (i: number, k: keyof CourtRow, v: string) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const setCount = (n: number) =>
    setRows((rs) => (n <= rs.length ? rs.slice(0, n) : [...rs, ...Array.from({ length: n - rs.length }, (_, i) => blank(rs.length + i + 1))]));
  /** Copy the first row's colour/cover/glass to every court. */
  const fillDown = () =>
    setRows((rs) => rs.map((r, i) => (i === 0 ? r : { ...r, surface_color: rs[0].surface_color, color_basis: rs[0].color_basis, cover: rs[0].cover, glass: rs[0].glass })));

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await courtsAdmin<{ saved: number; removed: number }>(`/venues/${venueId}/courts`, "PUT", { courts: rows });
      setErrors({});
      setMsg({ ok: true, text: `Saved ${res.saved}${res.removed ? `, removed ${res.removed}` : ""}.` });
      await onSaved();
    } catch (e) {
      if (e instanceof AdminApiError) setErrors(e.errors);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  const sel = (i: number, k: keyof CourtRow, options: readonly string[]) => (
    <select value={rows[i][k] ?? ""} onChange={(e) => update(i, k, e.target.value)}
      className={`${inputCls} ${errors[`${i}.${k}`] ? "border-rose-500" : ""}`} title={errors[`${i}.${k}`]}>
      <option value="">—</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <div className={cardCls}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-white">Courts ({rows.length})</h3>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <label htmlFor="court-count">Set count</label>
          <input id="court-count" type="number" min={0} max={60} value={rows.length}
            onChange={(e) => setCount(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
            className={`${inputCls} w-20`} />
          {rows.length > 1 && <button type="button" onClick={fillDown} className={btnCls}>Copy row 1 to all</button>}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No courts recorded. Set a count to add them.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="pb-1.5 pr-2 font-medium">Label</th>
                <th className="pb-1.5 pr-2 font-medium">Colour</th>
                <th className="pb-1.5 pr-2 font-medium">Colour from</th>
                <th className="pb-1.5 pr-2 font-medium">Cover</th>
                <th className="pb-1.5 pr-2 font-medium">Glass</th>
                <th className="pb-1.5 pr-2 font-medium">Status</th>
                <th className="pb-1.5 pr-2 font-medium">Added</th>
                <th className="pb-1.5 pr-2 font-medium">Removed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.court_id ?? `new-${i}`} className="align-top">
                  <td className="py-1 pr-2"><input value={r.court_label} onChange={(e) => update(i, "court_label", e.target.value)} className={inputCls} /></td>
                  <td className="py-1 pr-2">{sel(i, "surface_color", SURFACE_COLORS)}</td>
                  <td className="py-1 pr-2">{sel(i, "color_basis", COLOR_BASES)}</td>
                  <td className="py-1 pr-2">{sel(i, "cover", COVERS)}</td>
                  <td className="py-1 pr-2"><input value={r.glass} onChange={(e) => update(i, "glass", e.target.value)} placeholder="Panoramic" className={inputCls} /></td>
                  <td className="py-1 pr-2">{sel(i, "status", VENUE_STATUSES)}</td>
                  <td className="py-1 pr-2"><input value={r.added} onChange={(e) => update(i, "added", e.target.value)} placeholder="2025-07" className={`${inputCls} ${errors[`${i}.added`] ? "border-rose-500" : ""}`} /></td>
                  <td className="py-1 pr-2"><input value={r.removed} onChange={(e) => update(i, "removed", e.target.value)} className={`${inputCls} ${errors[`${i}.removed`] ? "border-rose-500" : ""}`} /></td>
                  <td className="py-1">
                    <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} title="Remove court"
                      className="rounded p-1.5 text-slate-500 hover:text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setRows((rs) => [...rs, blank(rs.length + 1)])} className={btnCls}>
          <Plus className="h-3.5 w-3.5" /> Add court
        </button>
        <button type="button" onClick={() => void save()} disabled={busy || !dirty} className={primaryBtnCls}>
          {busy ? "Saving…" : "Save courts"}
        </button>
        {dirty && <button type="button" onClick={() => setRows(initial)} className="text-xs text-slate-400 hover:text-white">Discard</button>}
        {msg && <span className={`text-xs ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function HistoryEditor({
  venueId,
  rows,
  onSaved,
}: {
  venueId: string;
  rows: CourtsAdminData["history"];
  onSaved: () => Promise<void>;
}) {
  const [event, setEvent] = useState<string>("Opened");
  const [date, setDate] = useState("");
  const [source, setSource] = useState("");
  const [detail, setDetail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sorted = rows.slice().sort((a, b) => (a.event_date ?? "9999").localeCompare(b.event_date ?? "9999") || a.id - b.id);

  async function add() {
    setBusy(true);
    setMsg(null);
    try {
      await courtsAdmin(`/venues/${venueId}/history`, "POST", { event, date, source, detail });
      setDate("");
      setSource("");
      setDetail("");
      await onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: number) {
    if (!window.confirm("Delete this history entry?")) return;
    try {
      await courtsAdmin(`/venues/${venueId}/history?id=${id}`, "DELETE");
      await onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    }
  }

  return (
    <div className={cardCls}>
      <h3 className="mb-3 text-sm font-bold text-white">History</h3>
      {sorted.length > 0 && (
        <ul className="mb-3 space-y-1 text-sm">
          {sorted.map((h) => (
            <li key={h.id} className="flex items-start justify-between gap-2">
              <span>
                <span className="text-slate-100">{h.event}</span>
                <span className="text-slate-400"> · {formatPartialDate(h.event_date, h.date_precision) ?? "date unknown"}</span>
                {h.detail && <span className="text-xs text-slate-500"> · {h.detail}</span>}
              </span>
              <button type="button" onClick={() => void remove(h.id)} title="Delete"
                className="rounded p-1 text-slate-600 hover:text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[9rem_8rem_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label className={labelCls} htmlFor="hist-event">Event</label>
          <select id="hist-event" value={event} onChange={(e) => setEvent(e.target.value)} className={inputCls}>
            {HISTORY_EVENTS.map((e) => <option key={e}>{e}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="hist-date">Date</label>
          <input id="hist-date" value={date} onChange={(e) => setDate(e.target.value)} placeholder="2025-07" className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="hist-source">Source</label>
          <input id="hist-source" value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://…" className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="hist-detail">Internal detail</label>
          <input id="hist-detail" value={detail} onChange={(e) => setDetail(e.target.value)} className={inputCls} />
        </div>
        <button type="button" onClick={() => void add()} disabled={busy} className={primaryBtnCls}>Add</button>
      </div>
      {msg && <p className="mt-2 text-xs text-rose-400">{msg}</p>}
    </div>
  );
}
