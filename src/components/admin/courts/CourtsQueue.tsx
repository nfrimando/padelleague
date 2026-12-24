"use client";

import { useMemo, useState } from "react";
import { EyeOff, Eye, ImageIcon, Star } from "lucide-react";
import { FIELD_LABELS, venueToForm, type VenueForm } from "@/lib/courts/inputs";
import { photoUrl } from "@/lib/courts/photos";
import { btnCls, cardCls, courtsAdmin, primaryBtnCls, type AdminSubmission, type CourtsAdminData } from "./api";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Suggestions, photos and reviews waiting for an admin. */
export default function CourtsQueue({ data, onChanged }: { data: CourtsAdminData; onChanged: () => Promise<void> }) {
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const venueName = useMemo(() => new Map(data.venues.map((v) => [v.venue_id, v.name])), [data.venues]);
  const open = data.submissions.filter((s) => s.review_status === "New");
  const done = data.submissions.filter((s) => s.review_status !== "New");
  const pendingPhotos = data.photos.filter((p) => p.status === "pending");

  const act = async (path: string, body: unknown) => {
    setError(null);
    try {
      await courtsAdmin(path, "PATCH", body);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    }
  };

  return (
    <div className="space-y-6">
      {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}

      <section className="space-y-2">
        <h3 className="text-sm font-bold text-white">Suggestions ({open.length})</h3>
        {open.length === 0 && <p className="text-sm text-slate-500">Nothing to review.</p>}
        {open.map((s) => (
          <SubmissionCard key={s.id} s={s} data={data} venueName={venueName} onAct={act} />
        ))}
        {done.length > 0 && (
          <button type="button" onClick={() => setShowDone((v) => !v)} className="text-xs text-slate-400 hover:text-white">
            {showDone ? "Hide" : "Show"} {done.length} reviewed
          </button>
        )}
        {showDone && done.map((s) => <SubmissionCard key={s.id} s={s} data={data} venueName={venueName} onAct={act} />)}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold text-white">Photos waiting ({pendingPhotos.length})</h3>
        {pendingPhotos.length === 0 && <p className="text-sm text-slate-500">No photos to review.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {pendingPhotos.map((p) => (
            <div key={p.id} className={`${cardCls} space-y-2 !p-2`}>
              <a href={photoUrl(p.storage_path)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(p.storage_path)} alt={p.caption ?? ""} className="aspect-[4/3] w-full object-cover" />
              </a>
              <div className="px-1 text-xs">
                <p className="font-medium text-white">{venueName.get(p.venue_id) ?? p.venue_id}</p>
                {p.caption && <p className="text-slate-300">{p.caption}</p>}
                <p className="text-slate-500">{p.credit_name ? `By ${p.credit_name} · ` : ""}{when(p.created_at)}</p>
              </div>
              <div className="flex flex-wrap gap-2 px-1 pb-1">
                <button type="button" onClick={() => void act(`/photos/${p.id}`, { action: "approve" })} className={primaryBtnCls}>Approve</button>
                <button type="button" onClick={() => void act(`/photos/${p.id}`, { action: "cover" })} className={btnCls}>
                  <ImageIcon className="h-3.5 w-3.5" /> Approve as cover
                </button>
                <button type="button" onClick={() => void act(`/photos/${p.id}`, { action: "reject" })}
                  className={`${btnCls} hover:!border-rose-500/50 hover:!text-rose-400`}>Reject</button>
              </div>
            </div>
          ))}
        </div>
        <PublishedPhotos data={data} venueName={venueName} onAct={act} />
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold text-white">Latest reviews</h3>
        {data.reviews.length === 0 && <p className="text-sm text-slate-500">No reviews yet.</p>}
        <ul className="space-y-2">
          {data.reviews.map((r) => (
            <li key={r.id} className={`${cardCls} flex items-start justify-between gap-3 ${r.hidden ? "opacity-60" : ""}`}>
              <div className="min-w-0 text-sm">
                <p className="text-white">
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    {r.rating}<Star className="h-3 w-3 fill-current" />
                  </span>{" "}
                  <span className="font-medium">{venueName.get(r.venue_id) ?? r.venue_id}</span>
                  <span className="text-xs text-slate-500"> · {r.author_name}{r.player_id ? " (member)" : ""} · {when(r.updated_at)}</span>
                </p>
                {r.body && <p className="mt-1 whitespace-pre-line text-slate-300">{r.body}</p>}
              </div>
              <button type="button" onClick={() => void act(`/reviews/${r.id}`, { hidden: !r.hidden })} className={btnCls}>
                {r.hidden ? <><Eye className="h-3.5 w-3.5" /> Unhide</> : <><EyeOff className="h-3.5 w-3.5" /> Hide</>}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function SubmissionCard({
  s,
  data,
  venueName,
  onAct,
}: {
  s: AdminSubmission;
  data: CourtsAdminData;
  venueName: Map<string, string>;
  onAct: (path: string, body: unknown) => Promise<void>;
}) {
  const venue = s.venue_id ? data.venues.find((v) => v.venue_id === s.venue_id) ?? null : null;
  const current = venue ? venueToForm(venue) : null;
  const proposed = Object.entries(s.proposed ?? {}) as [keyof VenueForm, string][];
  const [picked, setPicked] = useState<Set<string>>(() => new Set(proposed.map(([k]) => k)));
  const isOpen = s.review_status === "New";

  return (
    <div className={`${cardCls} space-y-2`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p>
          <span className="font-medium text-white">{s.venue_id ? venueName.get(s.venue_id) ?? s.venue_id : `New club: ${s.new_venue_name}`}</span>
          <span className="text-xs text-slate-400"> · {s.change_type} · #{s.id} · {when(s.submitted_at)}{s.user_id ? " · signed in" : ""}</span>
        </p>
        {!isOpen && <span className={`text-xs ${s.review_status === "Approved" ? "text-emerald-400" : "text-slate-500"}`}>{s.review_status}</span>}
      </div>
      {s.details && <p className="whitespace-pre-line text-sm text-slate-300">{s.details}</p>}
      {proposed.length > 0 && (
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wide text-slate-500">
            <tr><th className="w-6" /><th className="py-1">Field</th><th className="py-1">Now</th><th className="py-1">Suggested</th></tr>
          </thead>
          <tbody>
            {proposed.map(([k, v]) => (
              <tr key={k} className="border-t border-slate-800">
                <td className="py-1">
                  {isOpen && (
                    <input type="checkbox" checked={picked.has(k)} aria-label={`Apply ${FIELD_LABELS[k] ?? k}`}
                      onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(k); else n.delete(k); return n; })} />
                  )}
                </td>
                <td className="py-1 pr-2 text-slate-400">{FIELD_LABELS[k] ?? k}</td>
                <td className="py-1 pr-2 text-slate-500 line-through decoration-slate-600">{current?.[k] || "—"}</td>
                <td className="py-1 break-all text-emerald-300">{v || "(clear)"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-xs text-slate-500">
        {s.source_url && (
          <>Source: <a href={s.source_url} target="_blank" rel="noreferrer nofollow" className="break-all text-[#00C8DC] hover:underline">{s.source_url}</a>{" "}</>
        )}
        {s.contact_private && <>· Contact (private): {s.contact_private}</>}
      </p>
      <div className="flex flex-wrap gap-2">
        {isOpen ? (
          <>
            <button type="button" onClick={() => void onAct(`/submissions/${s.id}`, { action: "approve", fields: [...picked] })}
              className={primaryBtnCls}>
              {proposed.length > 0 ? `Approve & apply ${picked.size}` : "Mark done"}
            </button>
            <button type="button" onClick={() => void onAct(`/submissions/${s.id}`, { action: "reject" })} className={btnCls}>Reject</button>
          </>
        ) : (
          <button type="button" onClick={() => void onAct(`/submissions/${s.id}`, { action: "reopen" })} className={btnCls}>Reopen</button>
        )}
      </div>
    </div>
  );
}

function PublishedPhotos({
  data,
  venueName,
  onAct,
}: {
  data: CourtsAdminData;
  venueName: Map<string, string>;
  onAct: (path: string, body: unknown) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const approved = data.photos.filter((p) => p.status === "approved");
  if (approved.length === 0) return null;
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-xs text-slate-400 hover:text-white">
        {open ? "Hide" : "Manage"} {approved.length} published photo{approved.length === 1 ? "" : "s"}
      </button>
      {open && (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-6">
          {approved.map((p) => (
            <li key={p.id} className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl(p.storage_path)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
              <p className="truncate text-[11px] text-slate-400">{venueName.get(p.venue_id)}{p.is_cover ? " · cover" : ""}</p>
              <div className="flex gap-2 text-[11px]">
                <button type="button" onClick={() => void onAct(`/photos/${p.id}`, { action: p.is_cover ? "uncover" : "cover" })}
                  className="text-[#00C8DC] hover:underline">{p.is_cover ? "Unset cover" : "Make cover"}</button>
                <button type="button" onClick={() => void onAct(`/photos/${p.id}`, { action: "reject" })}
                  className="text-rose-400 hover:underline">Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
