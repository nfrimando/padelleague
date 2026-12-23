"use client";

import { ExternalLink, MapPin, Pencil } from "lucide-react";
import { formatExactDate, formatPartialDate } from "@/lib/courts/dates";
import type { Venue } from "@/lib/courts/types";
import { ColorSwatches, SourceLink, StatusPill, hostOf } from "./bits";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[8rem_1fr] sm:gap-3">
      <dt className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3] sm:pt-0.5">{label}</dt>
      <dd className="text-sm text-[#D5DEEE]">{children}</dd>
    </div>
  );
}

function countBy(values: (string | null)[]): string {
  const m = new Map<string, number>();
  for (const v of values) m.set(v ?? "Unknown", (m.get(v ?? "Unknown") ?? 0) + 1);
  return [...m.entries()].map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ");
}

export default function VenueCard({ venue: v, onSuggest }: { venue: Venue; onSuggest: () => void }) {
  const where = [v.city, v.province, v.region].filter(Boolean).join(", ");
  const opened = formatPartialDate(v.opened_on, v.opened_precision);
  const closed = formatPartialDate(v.closed_on, v.closed_precision);
  const lastChecked = formatExactDate(v.last_checked);
  const knownColors = v.colors.filter((c) => c.color);
  const sources = [v.source_1, v.source_2].filter((s): s is string => !!s);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={v.status} colors={v.colors} />
        {!v.hasLocation && (
          <span className="inline-flex items-center gap-1 text-xs text-[#687FA3]">
            <MapPin className="h-3 w-3" aria-hidden="true" /> Location pending
          </span>
        )}
        {v.fakeLocation && <span className="text-xs font-bold text-amber-400">DEV: fake location</span>}
      </div>

      <dl className="space-y-3">
        {(v.aliases.length > 0 || v.pastNames.length > 0) && (
          <Row label="Other names">
            <ul className="space-y-0.5">
              {v.pastNames.map((n) => {
                const from = formatPartialDate(n.used_from, n.used_from_precision);
                const until = formatPartialDate(n.used_until, n.used_until_precision);
                const span = from || until ? ` (${from ?? "?"} – ${until ?? "?"})` : "";
                return <li key={`n-${n.id}`}>{n.name}<span className="text-[#8A9BBA]">{span}</span> <span className="text-xs text-[#687FA3]">· former name</span></li>;
              })}
              {v.aliases
                .filter((a) => !v.pastNames.some((n) => n.name === a))
                .map((a) => <li key={`a-${a}`}>{a} <span className="text-xs text-[#687FA3]">· also known as</span></li>)}
            </ul>
          </Row>
        )}
        <Row label="Location">{where || "Unknown"}</Row>
        <Row label="Courts">
          {v.courtsRecorded === 0 ? (
            "Court count unknown"
          ) : (
            <span className="flex flex-col gap-1">
              <span>
                {v.courtsRecorded} recorded
                {v.status !== "Closed" && ` · ${v.courtsOpen} open`}
              </span>
              <span className="flex items-center gap-2 text-[#8A9BBA]">
                <ColorSwatches colors={v.colors} />
                {knownColors.length
                  ? knownColors.map((c) => `${c.count} ${c.color!.toLowerCase()}`).join(", ") +
                    (knownColors.length < v.colors.length ? ", rest unknown" : "")
                  : "Surface colour unknown"}
              </span>
            </span>
          )}
        </Row>
        {v.courtsRecorded > 0 && <Row label="Cover">{countBy(v.courts.map((c) => c.cover))}</Row>}
        {v.courts.some((c) => c.glass) && <Row label="Glass">{countBy(v.courts.map((c) => c.glass))}</Row>}
        <Row label="Opened">{opened ?? "Date unknown"}</Row>
        {(v.status === "Closed" || v.closed_on) && <Row label="Closed">{closed ?? "Closing date unknown"}</Row>}
        {(v.venue_type || v.access) && (
          <Row label="Type">{[v.venue_type, v.access && `${v.access} access`].filter(Boolean).join(" · ")}</Row>
        )}
        {v.operator && <Row label="Operator">{v.operator}</Row>}
      </dl>

      {v.booking_url && (
        <a
          href={v.booking_url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-2 rounded-full border border-[#00C8DC]/40 bg-[#00C8DC]/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#00C8DC] transition-colors hover:bg-[#00C8DC]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00C8DC]"
        >
          Book · {hostOf(v.booking_url) ?? "website"}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}

      {v.courtsRecorded > 0 && (
        <details className="group rounded-lg border border-[#22304a]">
          <summary className="cursor-pointer select-none px-3 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA] hover:text-white">
            Court by court
          </summary>
          <ul className="divide-y divide-[#162032] border-t border-[#22304a] text-xs">
            {v.courts.map((c) => (
              <li key={c.court_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-[#D5DEEE]">{c.court_label ?? c.court_id}</span>
                <span className="text-[#8A9BBA]">
                  {[
                    c.surface_color ? `${c.surface_color}${c.color_basis ? ` (${c.color_basis.toLowerCase()})` : ""}` : "Colour unknown",
                    c.cover,
                    c.glass,
                    c.status !== v.status ? c.status : null,
                  ].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {v.history.length > 0 && (
        <div>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3]">History</h3>
          <ol className="space-y-1.5 border-l border-[#22304a] pl-4 text-sm">
            {v.history.map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full bg-[#26375A]" aria-hidden="true" />
                <span className="text-[#D5DEEE]">{h.event}</span>
                <span className="text-[#8A9BBA]"> · {formatPartialDate(h.event_date, h.date_precision) ?? "date unknown"}</span>
                {h.source && <span className="text-xs text-[#687FA3]"> · <SourceLink source={h.source} /></span>}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="space-y-1 border-t border-[#162032] pt-4 text-xs text-[#8A9BBA]">
        {sources.length > 0 && (
          <p>
            Sources:{" "}
            {sources.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                <SourceLink source={s} />
              </span>
            ))}
          </p>
        )}
        <p>Last checked: {lastChecked ?? "unknown"}</p>
      </div>

      <button
        type="button"
        onClick={onSuggest}
        className="inline-flex items-center gap-2 rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00C8DC]"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        Suggest an edit
      </button>
    </div>
  );
}
