"use client";

import { useEffect, useRef, useState } from "react";
import { CHANGE_TYPES, type ChangeType } from "@/lib/courts/types";
import { SUBMISSION_LIMITS, validateSubmission } from "@/lib/courts/submission";

const inputCls =
  "w-full rounded-lg border border-[#22304a] bg-[#0B111C] px-3 py-2 text-sm text-white placeholder:text-[#4A5A78] focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#8A9BBA]";

export default function SuggestEditForm({
  venueId,
  venueName,
  onDone,
}: {
  /** null = "Add a missing club" */
  venueId: string | null;
  venueName: string | null;
  onDone: () => void;
}) {
  const isNew = venueId === null;
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);
  const [changeType, setChangeType] = useState<ChangeType>(isNew ? "New venue" : "Other");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = {
      venue_id: venueId,
      new_venue_name: fd.get("new_venue_name"),
      change_type: changeType,
      details: fd.get("details"),
      source_url: fd.get("source_url"),
      contact_private: fd.get("contact_private"),
      website: fd.get("website"), // honeypot
      elapsed_ms: Date.now() - startedAt.current,
    };
    const v = validateSubmission(body);
    if (!v.ok) {
      setErrors(v.errors);
      const first = Object.keys(v.errors)[0];
      (e.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    setErrors({});
    setState("sending");
    try {
      const res = await fetch("/api/courts/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { error?: string; errors?: Record<string, string> } | null;
      if (res.ok) {
        setState("sent");
        return;
      }
      if (json?.errors) setErrors(json.errors);
      setServerMsg(json?.error ?? "Something went wrong. Please try again.");
      setState("failed");
    } catch {
      setServerMsg("Couldn't reach the server. Check your connection and try again.");
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <div className="space-y-4" role="status">
        <p className="text-sm text-white">Thanks! Your suggestion was sent.</p>
        <p className="text-sm text-[#8A9BBA]">Every suggestion is checked by hand before the map changes, so it may take a few days to appear.</p>
        <button type="button" onClick={onDone} className="rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white hover:border-[#00C8DC]/50 hover:text-[#00C8DC]">
          Done
        </button>
      </div>
    );
  }

  const err = (k: string) =>
    errors[k] ? <p id={`${k}-err`} className="mt-1 text-xs text-red-300">{errors[k]}</p> : null;
  const describedBy = (k: string, extra?: string) => [errors[k] ? `${k}-err` : null, extra].filter(Boolean).join(" ") || undefined;

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4"
      onInput={(e) => {
        const name = (e.target as HTMLInputElement).name;
        if (name && errors[name]) {
          setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== name)));
        }
      }}
    >
      {!isNew && venueName && (
        <p className="text-sm text-[#8A9BBA]">
          Suggesting a change to <span className="font-semibold text-white">{venueName}</span>.
        </p>
      )}

      {isNew ? (
        <div>
          <label htmlFor="new_venue_name" className={labelCls}>Club name</label>
          <input id="new_venue_name" name="new_venue_name" maxLength={SUBMISSION_LIMITS.newVenueName} className={inputCls}
            aria-invalid={!!errors.new_venue_name} aria-describedby={describedBy("new_venue_name")} autoComplete="off" />
          {err("new_venue_name")}
        </div>
      ) : (
        <div>
          <label htmlFor="change_type" className={labelCls}>What should change?</label>
          <select id="change_type" name="change_type" value={changeType}
            onChange={(e) => setChangeType(e.target.value as ChangeType)} className={`${inputCls} cursor-pointer`}>
            {CHANGE_TYPES.filter((t) => t !== "New venue").map((t) => (
              <option key={t} value={t}>{t === "Closure" ? "It has closed" : t}</option>
            ))}
          </select>
          {err("change_type")}
        </div>
      )}

      <div>
        <label htmlFor="details" className={labelCls}>Details</label>
        <textarea id="details" name="details" rows={4} maxLength={SUBMISSION_LIMITS.details.max} className={inputCls}
          placeholder={isNew ? "City, number of courts, indoor/outdoor, when it opened…" : "What's wrong or missing, and what's correct?"}
          aria-invalid={!!errors.details} aria-describedby={describedBy("details")} />
        {err("details")}
      </div>

      <div>
        <label htmlFor="source_url" className={labelCls}>Source link <span className="normal-case tracking-normal text-[#687FA3]">(optional)</span></label>
        <input id="source_url" name="source_url" type="url" inputMode="url" maxLength={SUBMISSION_LIMITS.sourceUrl} className={inputCls}
          placeholder="https://…" aria-invalid={!!errors.source_url} aria-describedby={describedBy("source_url")} />
        {err("source_url")}
      </div>

      <div>
        <label htmlFor="contact_private" className={labelCls}>Your contact <span className="normal-case tracking-normal text-[#687FA3]">(optional)</span></label>
        <input id="contact_private" name="contact_private" maxLength={SUBMISSION_LIMITS.contact} className={inputCls}
          placeholder="Email or social handle" autoComplete="email"
          aria-invalid={!!errors.contact_private} aria-describedby={describedBy("contact_private", "contact-note")} />
        <p id="contact-note" className="mt-1 text-xs text-[#687FA3]">Never shown publicly. Only used if we need to ask about your suggestion.</p>
        {err("contact_private")}
      </div>

      {/* Honeypot: hidden from people and assistive tech, bots tend to fill it. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {state === "failed" && serverMsg && <p role="alert" className="text-sm text-red-300">{serverMsg}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={state === "sending"}
          className="rounded-full bg-[#00C8DC] px-5 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60">
          {state === "sending" ? "Sending…" : "Send suggestion"}
        </button>
        <button type="button" onClick={onDone} className="px-2 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA] hover:text-white">
          Cancel
        </button>
      </div>
    </form>
  );
}
