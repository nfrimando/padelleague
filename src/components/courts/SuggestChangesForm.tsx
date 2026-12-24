"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import {
  ACCESS_OPTIONS, FIELD_LABELS, SUGGESTABLE_FIELDS, VENUE_TYPE_OPTIONS,
  parseCoordinates, venueToForm, type SuggestableField,
} from "@/lib/courts/inputs";
import { validateProposed } from "@/lib/courts/submission";
import { VENUE_STATUSES, type Venue } from "@/lib/courts/types";
import { courtsAuthHeaders } from "./community";
import { accessBadge, venueTypeLabel } from "@/lib/courts/explore";

const inputCls =
  "w-full rounded-lg border border-[#22304a] bg-[#0B111C] px-3 py-2 text-sm text-white placeholder:text-[#4A5A78] focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
/** Milliseconds since `start` (outside the component so the purity lint knows it isn't render). */
const elapsedSince = (start: number) => Date.now() - start;

const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#8A9BBA]";

const HINTS: Partial<Record<SuggestableField, string>> = {
  opened: "2025, 2025-07 or 2025-07-14",
  closed: "Leave empty if it's still open",
  location: "Paste the Google Maps link of the club",
};

/**
 * Signed-in "Suggest changes": every editable field prefilled with what the page shows now.
 * Only changed fields are sent; an admin approves them field by field.
 */
export default function SuggestChangesForm({ venue, onDone }: { venue: Venue; onDone: () => void }) {
  const current = venueToForm(venue);
  const [values, setValues] = useState<Record<SuggestableField, string>>(
    () => Object.fromEntries(SUGGESTABLE_FIELDS.map((k) => [k, current[k]])) as Record<SuggestableField, string>,
  );
  const [details, setDetails] = useState("");
  const [source, setSource] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const changed = SUGGESTABLE_FIELDS.filter((k) => values[k].trim() !== current[k].trim());
  const coords = parseCoordinates(values.location);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const proposed = Object.fromEntries(changed.map((k) => [k, values[k]]));
    const check = validateProposed(proposed);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    if (changed.length === 0 && details.trim().length < 10) {
      setErrors({ details: "Change a field above or describe what's wrong (10+ characters)." });
      return;
    }
    setErrors({});
    setState("sending");
    setMsg(null);
    try {
      const res = await fetch("/api/courts/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await courtsAuthHeaders()) },
        body: JSON.stringify({
          venue_id: venue.venue_id,
          change_type: changed.includes("status") && values.status === "Closed" ? "Closure" : changed.some((k) => k === "opened" || k === "closed") ? "Dates" : "Other",
          proposed: changed.length ? proposed : null,
          details: details.trim() || null,
          source_url: source.trim() || null,
          elapsed_ms: elapsedSince(startedAt.current),
          website: "",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string> };
      if (!res.ok) {
        setErrors(json.errors ?? {});
        setMsg(json.error ?? "Something went wrong.");
        setState("idle");
        return;
      }
      setState("sent");
    } catch {
      setMsg("Couldn't reach the server. Check your connection and try again.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="space-y-4" role="status">
        <p className="text-sm text-white">Thanks! Your changes were sent{changed.length ? ` (${changed.length} field${changed.length === 1 ? "" : "s"})` : ""}.</p>
        <p className="text-sm text-[#8A9BBA]">An admin checks each suggestion before the page changes.</p>
        <button type="button" onClick={onDone}
          className="rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white hover:border-[#00C8DC]/50 hover:text-[#00C8DC]">
          Done
        </button>
      </div>
    );
  }

  const field = (k: SuggestableField) => {
    const isChanged = changed.includes(k);
    const common = {
      id: `sg-${k}`,
      value: values[k],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues((v) => ({ ...v, [k]: e.target.value })),
      className: `${inputCls} ${isChanged ? "border-[#00C8DC]/60" : ""}`,
      "aria-invalid": !!errors[k],
    };
    let control: React.ReactNode;
    if (k === "status") control = <select {...common}>{VENUE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>;
    else if (k === "access") control = <select {...common}><option value="">Not sure</option>{ACCESS_OPTIONS.map((s) => <option key={s} value={s}>{accessBadge(s) ?? s}</option>)}</select>;
    else if (k === "venue_type") control = <select {...common}><option value="">Not sure</option>{VENUE_TYPE_OPTIONS.map((s) => <option key={s} value={s}>{venueTypeLabel(s) ?? s}</option>)}</select>;
    else control = <input {...common} placeholder={HINTS[k]} />;
    return (
      <div key={k} className={k === "location" ? "sm:col-span-2" : ""}>
        <label htmlFor={`sg-${k}`} className={labelCls}>
          {FIELD_LABELS[k]}
          {isChanged && <span className="ml-1.5 normal-case tracking-normal text-[#00C8DC]">changed</span>}
        </label>
        {control}
        {k === "location" && values.location.trim() && isChanged && (
          <p className="mt-1 text-[11px]">
            {coords && coords !== "invalid" ? (
              <span className="inline-flex items-center gap-1 text-emerald-400"><Check size={12} /> {coords.latitude}, {coords.longitude}</span>
            ) : (
              <span className="text-amber-300">Use the full link from the address bar (short maps.app.goo.gl links don&apos;t include the location).</span>
            )}
          </p>
        )}
        {errors[k] && <p className="mt-1 text-xs text-red-300">{errors[k]}</p>}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-[#8A9BBA]">
        Fix anything that&apos;s wrong or missing about <span className="font-semibold text-white">{venue.name}</span>. Changed fields are highlighted.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{SUGGESTABLE_FIELDS.map(field)}</div>
      <div>
        <label htmlFor="sg-details" className={labelCls}>
          Anything else? <span className="normal-case tracking-normal text-[#687FA3]">(courts, colours, cover…)</span>
        </label>
        <textarea id="sg-details" rows={3} maxLength={4000} value={details} onChange={(e) => setDetails(e.target.value)}
          placeholder="e.g. They added 2 blue indoor courts in Oct 2026" className={inputCls} />
        {errors.details && <p className="mt-1 text-xs text-red-300">{errors.details}</p>}
      </div>
      <div>
        <label htmlFor="sg-source" className={labelCls}>Source link <span className="normal-case tracking-normal text-[#687FA3]">(optional)</span></label>
        <input id="sg-source" type="url" value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://…" className={inputCls} />
        {errors.source_url && <p className="mt-1 text-xs text-red-300">{errors.source_url}</p>}
      </div>
      {msg && <p role="alert" className="text-sm text-red-300">{msg}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={state === "sending"}
          className="rounded-full bg-[#00C8DC] px-5 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60">
          {state === "sending" ? "Sending…" : changed.length ? `Send ${changed.length} change${changed.length === 1 ? "" : "s"}` : "Send"}
        </button>
        <button type="button" onClick={onDone} className="px-2 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA] hover:text-white">
          Cancel
        </button>
      </div>
    </form>
  );
}
