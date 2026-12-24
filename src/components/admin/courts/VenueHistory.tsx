"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { HISTORY_EVENTS } from "@/lib/courts/inputs";
import { formatPartialDate } from "@/lib/courts/dates";
import { Button, ConfirmButton, Field, MoreOptions, Notice, inputCls } from "../ui";
import { courtsAdmin, type CourtsAdminData } from "./api";

/** Dated events for a venue (opened, expanded, renamed, closed…), oldest first. */
export function HistoryEditor({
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
    <div className="space-y-3">
      <h4 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
        History <span className="text-slate-600">{sorted.length}</span>
      </h4>
      {sorted.length > 0 && (
        <ul className="divide-y divide-slate-800/70 rounded-xl border border-slate-800 text-sm">
          {sorted.map((h) => (
            <li key={h.id} className="flex items-start justify-between gap-2 px-3 py-2">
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
      <MoreOptions label="Add a history entry">
        <div className="flex flex-col gap-3 sm:grid sm:grid-cols-2">
          <Field label="Event">
            <select value={event} onChange={(e) => setEvent(e.target.value)} className={inputCls}>
              {HISTORY_EVENTS.map((e) => <option key={e}>{e}</option>)}
            </select>
          </Field>
          <Field label="Date" optional hint="2025, 2025-07 or 2025-07-14">
            <input value={date} onChange={(e) => setDate(e.target.value)} placeholder="2025-07" className={inputCls} />
          </Field>
          <Field label="Source" optional>
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://…" className={inputCls} />
          </Field>
          <Field label="Internal detail" optional>
            <input value={detail} onChange={(e) => setDetail(e.target.value)} className={inputCls} />
          </Field>
        </div>
        {msg && <Notice tone="error">{msg}</Notice>}
        <div className="flex justify-end">
          <Button variant="primary" busy={busy} onClick={() => void add()}>Add entry</Button>
        </div>
      </MoreOptions>
    </div>
  );
}

/** For mistakes only (a duplicate, a test). A club that shut down is marked Closed instead. */
export function DeleteVenue({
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
    <div className="space-y-2 rounded-xl border border-rose-500/20 p-3">
      <h4 className="text-sm font-semibold text-slate-200">Delete venue</h4>
      <p className="text-xs text-slate-400">
        Only for a venue added by mistake. If the club shut down, set its status to Closed in Basics so its page and history stay.
        {hasSites && " This club has sites, so delete or move them first."}
        {parts.length > 0 && ` Deleting also removes its ${parts.join(", ")}, history and former names.`}
      </p>
      <ConfirmButton label={`Delete ${name}…`} confirmLabel="Delete for good" busy={busy} disabled={hasSites} onConfirm={() => void remove()} />
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
