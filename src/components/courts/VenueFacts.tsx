import { formatExactDate, formatPartialDate } from "@/lib/courts/dates";
import type { Venue } from "@/lib/courts/types";
import { ColorSwatches, SourceLink } from "./bits";
import { hasApproximateLocation, venueTypeLabel } from "@/lib/courts/explore";

const ACCESS_TEXT: Record<string, string> = {
  Public: "Anyone can book",
  Members: "Club members",
  Residents: "Residents and their guests",
  Guests: "Staying guests",
  Private: "By invitation only",
};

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

/** Everything we know about a venue: names, courts, dates, history and sources. */
export default function VenueFacts({ venue: v }: { venue: Venue }) {
  const where = [v.city, v.province, v.region].filter(Boolean).join(", ");
  const opened = formatPartialDate(v.opened_on, v.opened_precision);
  const closed = formatPartialDate(v.closed_on, v.closed_precision);
  const lastChecked = formatExactDate(v.last_checked);
  const knownColors = v.colors.filter((c) => c.color);
  const sources = [v.source_1, v.source_2].filter((s): s is string => !!s);
  // Clubs with sites label each court with its site.
  const siteLabel = new Map(v.sites.map((s) => [s.venue_id, s.label]));

  return (
    <div className="space-y-5">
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
        {v.venue_type && <Row label="Type">{venueTypeLabel(v.venue_type)}</Row>}
        {v.access && v.access !== "Unknown" && <Row label="Who can play">{ACCESS_TEXT[v.access] ?? v.access}</Row>}
        {hasApproximateLocation(v.venue_type) && (
          <Row label="Location">Approximate (within about 1 km), to protect the residents&apos; privacy</Row>
        )}
        {v.operator && <Row label="Operator">{v.operator}</Row>}
      </dl>

      {v.courtsRecorded > 0 && (
        <details className="group rounded-lg border border-[#22304a]">
          <summary className="cursor-pointer select-none px-3 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA] hover:text-white">
            Court by court
          </summary>
          <ul className="divide-y divide-[#162032] border-t border-[#22304a] text-xs">
            {v.courts.map((c) => (
              <li key={c.court_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-[#D5DEEE]">
                  {c.court_label ?? c.court_id}
                  {siteLabel.size > 0 && <span className="text-[#687FA3]"> · {siteLabel.get(c.venue_id) ?? ""}</span>}
                </span>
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

    </div>
  );
}
