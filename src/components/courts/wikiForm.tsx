"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Check, ExternalLink, Mail } from "lucide-react";
import { parseCoordinates } from "@/lib/courts/inputs";
import { CONTACT_EMAIL } from "@/lib/siteConfig";

// Shared bits of the court-map wiki forms (add a club, edit a club).

export const inputCls =
  "w-full rounded-lg border border-[#22304a] bg-[#0B111C] px-3 py-2 text-sm text-white placeholder:text-[#4A5A78] focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
export const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#8A9BBA]";
export const primaryBtn =
  "rounded-full bg-[#00C8DC] px-5 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60";
export const ghostBtn = "px-2 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA] hover:text-white";

/** Milliseconds since the form opened (sent with every write; bots are faster than people). */
export function useElapsed(): () => number {
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);
  return () => Date.now() - startedAt.current;
}

export function Labelled({ id, label, optional, hint, error, children }: {
  id: string; label: string; optional?: boolean; hint?: ReactNode; error?: string; children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelCls}>
        {label}
        {optional && <span className="ml-1 normal-case tracking-normal text-[#687FA3]">(optional)</span>}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-300">{error}</p> : hint ? <div className="mt-1 text-[11px] text-[#687FA3]">{hint}</div> : null}
    </div>
  );
}

/** Google Maps link or "lat, lng", with a live check of the coordinates it reads. */
export function LocationInput({ id, value, onChange, error, autoFocus }: {
  id: string; value: string; onChange: (v: string) => void; error?: string; autoFocus?: boolean;
}) {
  const coords = parseCoordinates(value);
  return (
    <Labelled
      id={id}
      label="Location on the map"
      error={error}
      hint={
        !value.trim() ? (
          <>In Google Maps, open the club and copy the link from the address bar, or right-click the pin and copy the numbers.</>
        ) : coords && coords !== "invalid" ? (
          <span className="inline-flex flex-wrap items-center gap-2 text-emerald-400">
            <Check size={12} /> {coords.latitude}, {coords.longitude}
            <a href={`https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#687FA3] hover:text-[#00C8DC]">
              check <ExternalLink size={11} />
            </a>
          </span>
        ) : (
          <span className="text-amber-300">
            Can&apos;t read a location from that. Short links (maps.app.goo.gl) don&apos;t include it: open the link first, then copy the full address-bar link.
          </span>
        )
      }
    >
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus}
        placeholder="https://www.google.com/maps/place/… or 14.5534, 121.0496" className={inputCls} aria-invalid={!!error} />
    </Labelled>
  );
}

/** Hidden honeypot field: people never see or fill it. */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
      <label htmlFor="wiki-website">Website</label>
      <input id="wiki-website" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** For people who'd rather not sign in. */
export function EmailInstead({ subject }: { subject: string }) {
  return (
    <p className="mt-4 border-t border-[#162032] pt-3 text-xs text-[#687FA3]">
      Rather not sign in?{" "}
      <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`} className="inline-flex items-center gap-1 font-bold text-[#00C8DC] hover:text-white">
        <Mail size={12} /> Email us
      </a>{" "}
      instead.
    </p>
  );
}
