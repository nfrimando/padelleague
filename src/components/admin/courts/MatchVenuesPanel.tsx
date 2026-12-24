"use client";

import { useState } from "react";
import { btnCls, cardCls, courtsAdmin, inputCls, type CourtsAdminData } from "./api";

/** Match labels (matches.venue) that don't resolve to a venue yet, with a one-click link. */
export default function MatchVenuesPanel({ data, onChanged }: { data: CourtsAdminData; onChanged: () => Promise<void> }) {
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function link(label: string) {
    const venueId = choice[label];
    if (!venueId) return;
    setBusy(label);
    setMsg(null);
    try {
      const res = await courtsAdmin<{ linked: number }>("/match-venues", "POST", { label, venue_id: venueId });
      setMsg(`Linked ${res.linked} match${res.linked === 1 ? "" : "es"} labelled “${label}”. Future matches with this label link automatically.`);
      await onChanged();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">
        League matches store the venue as typed text. Each label is linked to a club by its name or one of its
        “also known as” names. Labels below match no club yet, so their matches don&apos;t count in that club&apos;s league stats.
        If the club isn&apos;t listed, add it under Venues first.
      </p>
      {data.unlinkedLabels.length === 0 ? (
        <p className={`${cardCls} text-sm text-emerald-400`}>Every match label is linked to a venue.</p>
      ) : (
        <ul className="space-y-2">
          {data.unlinkedLabels.map((l) => (
            <li key={l.label} className={`${cardCls} flex flex-col gap-2 sm:flex-row sm:items-center`}>
              <span className="min-w-0 flex-1">
                <span className="font-medium text-white">“{l.label}”</span>
                <span className="ml-2 text-xs text-slate-400">{l.matches} match{l.matches === 1 ? "" : "es"}</span>
              </span>
              <select value={choice[l.label] ?? ""} onChange={(e) => setChoice((c) => ({ ...c, [l.label]: e.target.value }))}
                className={`${inputCls} sm:w-64`}>
                <option value="">Choose a venue…</option>
                {data.venues.map((v) => <option key={v.venue_id} value={v.venue_id}>{v.name}</option>)}
              </select>
              <button type="button" onClick={() => void link(l.label)} disabled={!choice[l.label] || busy === l.label} className={btnCls}>
                {busy === l.label ? "Linking…" : "Link"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="text-xs text-slate-300">{msg}</p>}
    </div>
  );
}
