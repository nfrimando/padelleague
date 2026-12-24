"use client";

import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { COLOR_BASES, partialDateText } from "@/lib/courts/inputs";
import { COVERS, SURFACE_COLORS, VENUE_STATUSES } from "@/lib/courts/types";
import { StepActions, type Step } from "../steps";
import { Button, Field, Notice, inputCls } from "../ui";
import { AdminApiError, courtsAdmin, type AdminCourt } from "./api";

export type CourtRow = {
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

export function toCourtRow(c: AdminCourt): CourtRow {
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

const blank = (n: number): CourtRow => ({
  court_id: null, court_label: `Court ${n}`, surface_color: "", color_basis: "", cover: "", glass: "",
  status: "Open", added: "", removed: "", notes: "",
});

/** Fields "Set all courts" can fill in one go. */
type Shared = "surface_color" | "cover" | "glass";

/**
 * The courts at a venue. The quick path is a count plus "set all courts" (colour, cover, glass);
 * each court can then differ, with dates and details folded away.
 */
export function VenueCourtsStep({
  venueId,
  initial,
  next,
  onNext,
  onSaved,
}: {
  venueId: string;
  initial: CourtRow[];
  next: Step | null;
  onNext: () => void;
  onSaved: (thenNext: boolean) => Promise<void>;
}) {
  const [rows, setRows] = useState<CourtRow[]>(initial.length ? initial : []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);

  const update = (i: number, k: keyof CourtRow, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const setCount = (n: number) =>
    setRows((rs) => (n <= rs.length ? rs.slice(0, n) : [...rs, ...Array.from({ length: n - rs.length }, (_, i) => ({
      ...blank(rs.length + i + 1),
      // New courts copy the last court's surface, so "add one more" needs no re-entry.
      ...(rs.length ? { surface_color: rs[rs.length - 1].surface_color, cover: rs[rs.length - 1].cover, glass: rs[rs.length - 1].glass } : {}),
    }))]));
  const setAll = (k: Shared, v: string) => setRows((rs) => rs.map((r) => ({ ...r, [k]: v })));
  const sharedValue = (k: Shared) => (rows.length && rows.every((r) => r[k] === rows[0][k]) ? rows[0][k] : "");

  async function save(thenNext: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await courtsAdmin<{ saved: number; removed: number }>(`/venues/${venueId}/courts`, "PUT", { courts: rows });
      setErrors({});
      setMsg({ ok: true, text: `Saved ${res.saved}${res.removed ? `, removed ${res.removed}` : ""}.` });
      await onSaved(thenNext);
    } catch (e) {
      if (e instanceof AdminApiError) setErrors(e.errors);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  const select = (value: string, onChange: (v: string) => void, options: readonly string[], placeholder = "—", invalid?: string) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} title={invalid}
      className={`${inputCls} ${invalid ? "border-rose-500" : ""}`}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)]">
        <Field label="How many courts?">
          <input type="number" inputMode="numeric" min={0} max={60} value={rows.length}
            onChange={(e) => setCount(Math.max(0, Math.min(60, Number(e.target.value) || 0)))} className={inputCls} />
        </Field>
        {rows.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Set all courts</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {select(sharedValue("surface_color"), (v) => setAll("surface_color", v), SURFACE_COLORS, "Colour…")}
              {select(sharedValue("cover"), (v) => setAll("cover", v), COVERS, "Cover…")}
              <input value={sharedValue("glass")} onChange={(e) => setAll("glass", e.target.value)} placeholder="Glass, e.g. Panoramic" className={inputCls} />
            </div>
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <Notice tone="info">No courts recorded. Enter how many there are.</Notice>
      ) : (
        <ul className="space-y-2">
          {rows.map((r, i) => {
            const err = (k: string) => errors[`${i}.${k}`];
            const hasErr = Object.keys(errors).some((k) => k.startsWith(`${i}.`));
            const expanded = open === i || hasErr;
            return (
              <li key={r.court_id ?? `new-${i}`} className="rounded-xl border border-slate-800 p-2.5">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))_auto]">
                  <input value={r.court_label} onChange={(e) => update(i, "court_label", e.target.value)} aria-label="Court name" className={`${inputCls} col-span-2 sm:col-span-1`} />
                  {select(r.surface_color, (v) => update(i, "surface_color", v), SURFACE_COLORS, "Colour…", err("surface_color"))}
                  {select(r.cover, (v) => update(i, "cover", v), COVERS, "Cover…", err("cover"))}
                  {select(r.status, (v) => update(i, "status", v), VENUE_STATUSES, "Status…", err("status"))}
                  <div className="flex items-center justify-end gap-0.5">
                    <button type="button" onClick={() => setOpen(expanded ? null : i)} aria-expanded={expanded} title="More details"
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
                      <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
                    </button>
                    <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} title="Remove court"
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-rose-400">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {expanded && (
                  <div className="mt-2 grid grid-cols-1 gap-2 border-t border-slate-800 pt-2 sm:grid-cols-2">
                    <Field label="Glass" optional>
                      <input value={r.glass} onChange={(e) => update(i, "glass", e.target.value)} placeholder="Panoramic" className={inputCls} />
                    </Field>
                    <Field label="Colour known from" optional>
                      {select(r.color_basis, (v) => update(i, "color_basis", v), COLOR_BASES)}
                    </Field>
                    <Field label="Added" optional hint={err("added") ?? "2025, 2025-07 or 2025-07-14"}>
                      <input value={r.added} onChange={(e) => update(i, "added", e.target.value)} placeholder="2025-07" className={`${inputCls} ${err("added") ? "border-rose-500" : ""}`} />
                    </Field>
                    <Field label="Removed" optional hint={err("removed")}>
                      <input value={r.removed} onChange={(e) => update(i, "removed", e.target.value)} className={`${inputCls} ${err("removed") ? "border-rose-500" : ""}`} />
                    </Field>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
        <Button variant="ghost" className="mr-auto" onClick={() => setCount(rows.length + 1)}>
          <Plus className="h-3.5 w-3.5" /> Add court
        </Button>
        <StepActions
          dirty={dirty}
          busy={busy}
          message={msg}
          next={next}
          onSave={(thenNext) => void save(thenNext)}
          onDiscard={() => { setRows(initial); setErrors({}); }}
          onNext={onNext}
          saveLabel="Save courts"
        />
      </div>
    </div>
  );
}
