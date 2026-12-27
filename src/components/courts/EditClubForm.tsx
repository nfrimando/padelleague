"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { ACCESS_OPTIONS, VENUE_TYPE_OPTIONS, courtsFollowingVenue, partialDateText, venueToForm, validateCourts } from "@/lib/courts/inputs";
import { accessBadge, venueTypeLabel } from "@/lib/courts/explore";
import { COVERS, SURFACE_COLORS, VENUE_STATUSES, type Venue } from "@/lib/courts/types";
import { COMMUNITY_FIELDS, validateCommunityEdit, type CommunityField } from "@/lib/courts/wiki";
import { courtsApi } from "./community";
import { Honeypot, Labelled, LocationInput, ghostBtn, inputCls, primaryBtn, useElapsed } from "./wikiForm";

type Court = {
  court_id: string | null;
  court_label: string;
  surface_color: string;
  cover: string;
  status: string;
  // Kept as they are (not edited here, but the save replaces the whole list).
  color_basis: string;
  glass: string;
  added: string;
  removed: string;
};

function courtsOf(v: Venue): Court[] {
  return v.courts
    .filter((c) => c.venue_id === v.venue_id)
    .map((c) => ({
      court_id: c.court_id,
      court_label: c.court_label ?? "",
      surface_color: c.surface_color ?? "",
      cover: c.cover ?? "",
      status: c.status,
      color_basis: c.color_basis ?? "",
      glass: c.glass ?? "",
      added: partialDateText(c.added_on, c.added_precision),
      removed: partialDateText(c.removed_on, c.removed_precision),
    }));
}

const LABELS: Record<CommunityField, string> = {
  name: "Name", status: "Status", city: "City", province: "Province", region: "Region",
  opened: "Opened", closed: "Closed", venue_type: "What is it", access: "Who can play", operator: "Run by", location: "Location",
};
const HINTS: Partial<Record<CommunityField, string>> = {
  opened: "2025, 2025-07 or 2025-07-14",
  closed: "Leave empty while it's open",
};

/**
 * Edit a club (wiki): fields prefilled with what the page shows; only changed fields are sent.
 * Courts are a short list (name, colour, cover, status). Saves live.
 */
export default function EditClubForm({ venue, onDone }: { venue: Venue; onDone: () => void }) {
  const router = useRouter();
  const elapsed = useElapsed();
  const current = venueToForm(venue);
  // Access has one "Not sure" choice (Unknown): an empty value shows as that too.
  const initial = Object.fromEntries(
    COMMUNITY_FIELDS.map((k) => [k, k === "access" ? current.access || "Unknown" : current[k]]),
  ) as Record<CommunityField, string>;
  const [values, setValues] = useState(initial);
  const initialCourts = courtsOf(venue);
  const [courts, setCourts] = useState<Court[]>(initialCourts);
  const [courtsOpen, setCourtsOpen] = useState(initialCourts.length === 0);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Set when a club status change moved some courts along, so the person sees it and can undo it.
  const [followNote, setFollowNote] = useState<string | null>(null);

  const changed = COMMUNITY_FIELDS.filter((k) => values[k].trim() !== initial[k].trim());
  const courtsChanged = JSON.stringify(courts) !== JSON.stringify(initialCourts);
  const dirty = changed.length > 0 || courtsChanged;
  const hasSites = venue.sites.length > 1;

  // The courts follow the club's status (closing a club closes its courts); they open up so the
  // person sees the change and can set any court back before saving.
  const setStatus = (status: string) => {
    const moves = courtsFollowingVenue(values.status, status, courts);
    setValues((s) => ({ ...s, status }));
    if (moves.size === 0) return setFollowNote(null);
    setCourts((cs) => cs.map((c, i) => (moves.has(i) ? { ...c, status: moves.get(i)! } : c)));
    setCourtsOpen(true);
    setFollowNote(`${moves.size === 1 ? "1 court" : `${moves.size} courts`} set to ${status} to match the club. Change any that differ.`);
  };

  const setCourt = (i: number, k: keyof Court, v: string) => setCourts((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const addCourt = () =>
    setCourts((cs) => {
      const last = cs[cs.length - 1];
      return [...cs, {
        court_id: null, court_label: `Court ${cs.length + 1}`, surface_color: last?.surface_color ?? "", cover: last?.cover ?? "",
        status: "Open", color_basis: "", glass: last?.glass ?? "", added: "", removed: "",
      }];
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty) return;
    if (!values.name.trim()) {
      setErrors({ name: "The name can't be empty." });
      return;
    }
    const form = Object.fromEntries(changed.map((k) => [k, values[k]]));
    const check = validateCommunityEdit(form);
    const courtCheck = courtsChanged ? validateCourts(courts) : ({ ok: true } as const);
    if (!check.ok || !courtCheck.ok) {
      setErrors({ ...(check.ok ? {} : check.errors), ...(courtCheck.ok ? {} : { courts: "Check the courts list." }) });
      return;
    }
    setErrors({});
    setMsg(null);
    setBusy(true);
    const common = { elapsed_ms: elapsed(), website };
    if (changed.length) {
      const res = await courtsApi(`/api/courts/venues/${venue.venue_id}`, "PATCH", { form, ...common });
      if (!res.ok) {
        setErrors(res.errors);
        setMsg(res.error);
        setBusy(false);
        return;
      }
    }
    if (courtsChanged) {
      const res = await courtsApi(`/api/courts/venues/${venue.venue_id}/courts`, "PUT", { courts, ...common });
      if (!res.ok) {
        setMsg(res.error);
        setCourtsOpen(true);
        setBusy(false);
        return;
      }
    }
    onDone();
    router.refresh();
  }

  const field = (k: CommunityField) => {
    if (k === "location") {
      return (
        <div key={k} className="sm:col-span-2">
          <LocationInput id="ed-location" value={values.location} onChange={(v) => setValues((s) => ({ ...s, location: v }))} error={errors.location} />
        </div>
      );
    }
    const common = {
      id: `ed-${k}`,
      value: values[k],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues((s) => ({ ...s, [k]: e.target.value })),
      className: `${inputCls} ${changed.includes(k) ? "border-[#00C8DC]/60" : ""}`,
      "aria-invalid": !!errors[k],
    };
    let control: React.ReactNode;
    if (k === "status") control = <select {...common} onChange={(e) => setStatus(e.target.value)}>{VENUE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>;
    else if (k === "access") control = <select {...common}>{ACCESS_OPTIONS.map((s) => <option key={s} value={s}>{s === "Public" ? "Anyone (public)" : s === "Unknown" ? "Not sure" : accessBadge(s) ?? s}</option>)}</select>;
    else if (k === "venue_type") control = <select {...common}><option value="">Not sure</option>{VENUE_TYPE_OPTIONS.map((s) => <option key={s} value={s}>{venueTypeLabel(s) ?? s}</option>)}</select>;
    else control = <input {...common} placeholder={HINTS[k]} maxLength={200} />;
    return (
      <div key={k} className={k === "name" ? "sm:col-span-2" : ""}>
        <Labelled id={`ed-${k}`} label={LABELS[k]} error={errors[k]}>{control}</Labelled>
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-[#8A9BBA]">
        Fix anything that&apos;s wrong or missing. Your changes show on the page right away; changed fields are highlighted.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{COMMUNITY_FIELDS.map(field)}</div>

      <div className="rounded-xl border border-[#162032]">
        <button type="button" onClick={() => setCourtsOpen((o) => !o)} aria-expanded={courtsOpen}
          className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-bold text-[#8A9BBA] hover:text-white">
          Courts <span className="ml-2 font-normal text-[#687FA3]">{courts.length ? `${courts.length} listed` : "none listed yet"}{courtsChanged ? " · changed" : ""}</span>
          <ChevronDown size={14} className={`ml-auto transition-transform ${courtsOpen ? "rotate-180" : ""}`} />
        </button>
        {courtsOpen && (
          <div className="space-y-2 border-t border-[#162032] p-3">
            {hasSites && <p className="text-[11px] text-[#687FA3]">These are the courts at {venue.name} itself. Courts at its other locations are edited by the league.</p>}
            {followNote && <p role="status" className="text-xs text-[#00C8DC]">{followNote}</p>}
            {courts.length === 0 && <p className="text-xs text-[#8A9BBA]">No courts listed. Add one per court.</p>}
            {courts.map((c, i) => (
              <div key={c.court_id ?? `new-${i}`} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))_auto]">
                <input value={c.court_label} onChange={(e) => setCourt(i, "court_label", e.target.value)} aria-label={`Court ${i + 1} name`} maxLength={100} className={`${inputCls} col-span-2 sm:col-span-1`} />
                <select value={c.surface_color} onChange={(e) => setCourt(i, "surface_color", e.target.value)} aria-label="Colour" className={inputCls}>
                  <option value="">Colour?</option>
                  {SURFACE_COLORS.map((s) => <option key={s}>{s}</option>)}
                </select>
                <select value={c.cover} onChange={(e) => setCourt(i, "cover", e.target.value)} aria-label="Cover" className={inputCls}>
                  <option value="">Cover?</option>
                  {COVERS.filter((s) => s !== "Unknown").map((s) => <option key={s}>{s}</option>)}
                </select>
                <select value={c.status} onChange={(e) => setCourt(i, "status", e.target.value)} aria-label="Status" className={inputCls}>
                  {VENUE_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={() => setCourts((cs) => cs.filter((_, j) => j !== i))} aria-label={`Remove ${c.court_label || "court"}`}
                  className="flex items-center justify-center rounded-lg p-2 text-[#687FA3] hover:bg-[#162032] hover:text-red-300">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {errors.courts && <p className="text-xs text-red-300">{errors.courts}</p>}
            <button type="button" onClick={addCourt} disabled={courts.length >= 40}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#22304a] px-3 py-1.5 text-xs font-bold text-white hover:border-[#00C8DC]/50 hover:text-[#00C8DC] disabled:cursor-not-allowed disabled:opacity-50">
              <Plus size={13} /> Add a court
            </button>
          </div>
        )}
      </div>

      <Honeypot value={website} onChange={setWebsite} />
      {msg && <p role="alert" className="text-sm text-red-300">{msg}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !dirty} className={primaryBtn}>
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}
