"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { courtsFollowingVenue } from "@/lib/courts/inputs";
import { VENUE_STATUSES, type VenueStatus } from "@/lib/courts/types";
import { Button, inputCls } from "../ui";
import type { CourtRow } from "./VenueCourtsStep";

export type FollowProposal = {
  from: string;
  to: string;
  /** Courts that would change, with the status each one gets (editable here). */
  courts: { court_id: string; label: string; current: string; next: VenueStatus }[];
};

/**
 * Asked when a venue's status change would move its courts too ("Closed" closes every court).
 * Each court's new status is prefilled and can be changed; the admin can also keep the courts
 * as they are.
 */
export function CourtsFollowDialog({
  proposal,
  busy,
  onConfirm,
  onKeepCourts,
  onCancel,
}: {
  proposal: FollowProposal;
  busy: boolean;
  onConfirm: (statuses: Record<string, VenueStatus>) => void;
  onKeepCourts: () => void;
  onCancel: () => void;
}) {
  const [next, setNext] = useState<Record<string, VenueStatus>>(() =>
    Object.fromEntries(proposal.courts.map((c) => [c.court_id, c.next])),
  );
  const panelRef = useRef<HTMLDivElement>(null);
  const n = proposal.courts.length;

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  // Only send courts that actually move.
  const changes = Object.fromEntries(
    proposal.courts.filter((c) => next[c.court_id] !== c.current).map((c) => [c.court_id, next[c.court_id]]),
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div aria-hidden className="absolute inset-0 cursor-pointer bg-slate-950/75 backdrop-blur-[2px]" onClick={() => !busy && onCancel()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="courts-follow-title"
        tabIndex={-1}
        className="relative flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-slate-800 bg-[#0D1524] shadow-2xl focus:outline-none sm:max-w-md sm:rounded-2xl"
      >
        <header className="border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <h2 id="courts-follow-title" className="text-base font-bold text-white">
            Change {n === 1 ? "its court" : `its ${n} courts`} too?
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            The venue goes from <span className="text-slate-200">{proposal.from}</span> to{" "}
            <span className="text-slate-200">{proposal.to}</span>. The map counts open courts, so courts
            should match. Change any that differ.
          </p>
        </header>
        <ul className="flex-1 space-y-2 overflow-y-auto px-4 py-3 sm:px-5">
          {proposal.courts.map((c) => (
            <li key={c.court_id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-slate-200">{c.label}</span>
              <span className="shrink-0 text-xs text-slate-500">{c.current}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              <select
                value={next[c.court_id]}
                onChange={(e) => setNext((s) => ({ ...s, [c.court_id]: e.target.value as VenueStatus }))}
                aria-label={`New status for ${c.label}`}
                className={`${inputCls} w-40 shrink-0 cursor-pointer`}
              >
                {VENUE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <Button variant="ghost" className="mr-auto" disabled={busy} onClick={onCancel}>Back</Button>
          <Button variant="secondary" disabled={busy} onClick={onKeepCourts}>Keep courts as they are</Button>
          <Button variant="primary" busy={busy} onClick={() => onConfirm(changes)}>
            Save venue &amp; courts
          </Button>
        </footer>
      </div>
    </div>
  );
}

/** The dialog's proposal for a status change, or null when no court would move. */
export function followProposal(from: string, to: string, rows: CourtRow[]): FollowProposal | null {
  const moves = courtsFollowingVenue(from, to, rows);
  const courts = rows.flatMap((r, i) => {
    const status = moves.get(i);
    return status && r.court_id
      ? [{ court_id: r.court_id, label: r.court_label || `Court ${i + 1}`, current: r.status, next: status }]
      : [];
  });
  return courts.length ? { from, to, courts } : null;
}
