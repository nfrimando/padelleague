"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, ExternalLink } from "lucide-react";
import { describeCourts, describeVenueChange } from "@/lib/courts/wiki";
import { Button, Chip, ConfirmButton, Notice } from "../ui";
import { cardCls, courtsAdmin, type AdminRevision, type CourtsAdminData } from "./api";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const KIND: Record<AdminRevision["kind"], string> = { create: "Added the club", edit: "Edited", courts: "Changed courts" };

/**
 * Every live edit to the court map, newest first. Community edits are already on the site;
 * undo restores the previous values (undoing "Added the club" deletes it). Verify locks a club.
 */
export default function RecentEdits({ data, onChanged }: { data: CourtsAdminData; onChanged: () => Promise<void> }) {
  const [who, setWho] = useState<"community" | "all">("community");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const venues = useMemo(() => new Map(data.venues.map((v) => [v.venue_id, v])), [data.venues]);
  const shown = data.revisions.filter((r) => who === "all" || !r.is_admin);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          Edits are live as soon as they&apos;re made. Undo restores what was there before; Verify locks the club for the community.
        </p>
        <div role="radiogroup" aria-label="Whose edits" className="flex gap-1">
          {(["community", "all"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={who === k} onClick={() => setWho(k)}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                who === k ? "border-[#00C8DC]/60 bg-[#00C8DC]/15 text-[#00C8DC]" : "border-slate-700 text-slate-400 hover:text-white"
              }`}>
              {k === "community" ? "Community" : "Everyone (incl. admins)"}
            </button>
          ))}
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {shown.length === 0 && <p className="text-sm text-slate-500">No edits yet.</p>}

      <ul className="space-y-2">
        {shown.map((r) => {
          const v = venues.get(r.venue_id);
          const rows =
            r.kind === "courts"
              ? [["Courts", describeCourts(r.before), describeCourts(r.after)] as [string, string, string]]
              : describeVenueChange(r.before as Record<string, unknown> | null, r.after as Record<string, unknown> | null);
          return (
            <li key={r.id} className={`${cardCls} space-y-2 ${r.reverted_at ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <a href={`/courts/${r.venue_id}`} target="_blank" className="inline-flex items-center gap-1 font-semibold text-white hover:text-[#00C8DC]">
                      {v?.name ?? r.venue_id} <ExternalLink className="h-3 w-3" />
                    </a>
                    <Chip tone={r.kind === "create" ? "cyan" : "slate"}>{KIND[r.kind]}</Chip>
                    {r.is_admin && <Chip tone="sky">admin</Chip>}
                    {v?.verified_at && <Chip tone="emerald">verified</Chip>}
                    {r.reverted_at && <Chip tone="amber">undone</Chip>}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {r.editor ?? "unknown user"} · {when(r.created_at)} · #{r.id}
                  </p>
                </div>
                {!r.reverted_at && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {v && !v.verified_at && (
                      <Button variant="ghost" busy={busy === `v${r.id}`}
                        onClick={() => void run(`v${r.id}`, () => courtsAdmin(`/venues/${r.venue_id}`, "PATCH", { verified: true }))}>
                        <BadgeCheck className="h-3.5 w-3.5" /> Verify
                      </Button>
                    )}
                    <ConfirmButton
                      label="Undo"
                      confirmLabel={r.kind === "create" ? "Delete the club" : "Undo this edit"}
                      busy={busy === `u${r.id}`}
                      onConfirm={() => void run(`u${r.id}`, () => courtsAdmin(`/revisions/${r.id}`, "POST", { action: "revert" }))}
                    />
                  </div>
                )}
              </div>
              <table className="w-full text-xs">
                <tbody>
                  {rows.map(([label, before, after]) => (
                    <tr key={label} className="align-top">
                      <td className="w-28 py-0.5 pr-2 text-slate-500">{label}</td>
                      <td className="py-0.5 text-slate-200">
                        {before && <span className="text-slate-500 line-through">{before}</span>}
                        {before && " → "}
                        <span>{after || <span className="text-slate-500">(cleared)</span>}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
