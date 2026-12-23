"use client";

import { colorHex } from "@/lib/courts/colors";
import type { ColorShare, VenueStatus } from "@/lib/courts/types";
import { MarkerShape } from "./VenueMarker";

const STATUS_CLASS: Record<VenueStatus, string> = {
  Open: "text-emerald-300 border-emerald-400/30 bg-emerald-400/10",
  "Temporarily closed": "text-orange-300 border-orange-400/30 bg-orange-400/10",
  Planned: "text-sky-300 border-sky-400/30 bg-sky-400/10",
  Unconfirmed: "text-amber-300 border-amber-400/30 bg-transparent",
  Closed: "text-slate-400 border-slate-500/30 bg-slate-500/10",
};

/** Status as text plus the same shape used on the map, so colour is never the only cue. */
export function StatusPill({ status, colors }: { status: VenueStatus; colors?: ColorShare[] }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${STATUS_CLASS[status]}`}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        <MarkerShape cx={5} cy={5} r={4.2} colors={colors ?? [{ color: null, count: 1 }]} status={status} strokeScale={0.6} />
      </svg>
      {status}
    </span>
  );
}

export function ColorSwatches({ colors, showUnknown = true }: { colors: ColorShare[]; showUnknown?: boolean }) {
  const shown = colors.filter((c) => showUnknown || c.color);
  if (shown.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-1">
      {shown.map((c) => (
        <span
          key={c.color ?? "unknown"}
          title={`${c.color ?? "Colour unknown"}: ${c.count} court${c.count === 1 ? "" : "s"}`}
          className="inline-block h-2.5 w-2.5 rounded-full border border-white/20"
          style={{ background: colorHex(c.color) }}
        />
      ))}
      <span className="sr-only">
        {shown.map((c) => `${c.count} ${c.color ? c.color.toLowerCase() : "unknown colour"}`).join(", ")}
      </span>
    </span>
  );
}

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** A source may be a URL or plain text (e.g. "Seen in person"). */
export function SourceLink({ source }: { source: string }) {
  const host = /^https?:\/\//.test(source) ? hostOf(source) : null;
  if (!host) return <span>{source}</span>;
  return (
    <a href={source} target="_blank" rel="noopener noreferrer nofollow" className="text-[#00C8DC] underline-offset-2 hover:underline">
      {host}
    </a>
  );
}
