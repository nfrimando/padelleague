import { BadgeCheck } from "lucide-react";
import { venueTypeLabel } from "@/lib/courts/explore";
import type { CourtsTotals } from "@/lib/courts/types";
import { VERIFIED_TOOLTIP } from "@/lib/courts/wiki";

const tile = "rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] px-3.5 py-3";
const big = "text-2xl font-black tabular-nums leading-none text-white";
const label = "text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3]";
const sub = "mt-1.5 text-[11px] leading-snug text-[#8A9BBA]";

/** Plural with the count: "1 club", "3 clubs". */
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * The /courts numbers, each with what it counts: venues (a club with several sites counts once),
 * courts (open vs recorded, and venues whose count we don't know), what the places are, and how
 * many an admin has verified.
 */
export default function CourtsStats({ totals }: { totals: CourtsTotals }) {
  const types = Object.entries(totals.venuesByType)
    .filter(([t]) => t)
    .sort((a, b) => b[1] - a[1]);
  const shownTypes = types.slice(0, 3);
  const otherTypes = types.slice(3).reduce((s, [, c]) => s + c, 0);
  const typeNotSet = totals.venuesByType[""] ?? 0;
  const verifiedPct = totals.venues ? Math.round((totals.verified / totals.venues) * 100) : 0;
  const extraSites = totals.locations - totals.venues;

  return (
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
      <div className={tile}>
        <dt className={label}>Venues</dt>
        <dd className="mt-1.5">
          <span className={big}>{totals.venues}</span>
          <p className={sub}>
            {totals.venuesByStatus.Open} open
            {totals.venuesByStatus.Closed ? ` · ${totals.venuesByStatus.Closed} closed` : ""}
            {extraSites > 0 ? ` · ${n(extraSites, "extra site")}` : ""}
          </p>
        </dd>
      </div>

      <div className={tile}>
        <dt className={label}>Courts</dt>
        <dd className="mt-1.5">
          <span className={big}>{totals.courtsOpen}</span> <span className="text-xs text-[#8A9BBA]">open</span>
          <p className={sub}>
            {totals.courtsRecorded} recorded
            {totals.venuesWithoutCourts > 0 && (
              <span title="These venues have no courts listed yet, so the real total is higher.">
                {" "}· {n(totals.venuesWithoutCourts, "venue")} not counted yet
              </span>
            )}
          </p>
        </dd>
      </div>

      <div className={tile}>
        <dt className={label}>What they are</dt>
        <dd className="mt-1.5 space-y-0.5 text-xs text-[#C8D3E6]">
          {shownTypes.map(([t, c]) => (
            <p key={t} className="flex items-baseline justify-between gap-2">
              <span className="truncate">{t === "Club" ? "Clubs" : venueTypeLabel(t)}</span>
              <b className="font-black tabular-nums text-white">{c}</b>
            </p>
          ))}
          {otherTypes > 0 && (
            <p className="flex items-baseline justify-between gap-2 text-[#8A9BBA]">
              <span>Other</span>
              <b className="font-black tabular-nums">{otherTypes}</b>
            </p>
          )}
          {typeNotSet > 0 && (
            <p className="flex items-baseline justify-between gap-2 text-[#687FA3]">
              <span>Not set</span>
              <b className="font-black tabular-nums">{typeNotSet}</b>
            </p>
          )}
        </dd>
      </div>

      <div className={tile} title={VERIFIED_TOOLTIP}>
        <dt className={`${label} flex items-center gap-1`}>
          <BadgeCheck className="h-3 w-3 text-[#7FE7F2]" aria-hidden="true" /> Verified
        </dt>
        <dd className="mt-1.5">
          <span className={big}>{totals.verified}</span> <span className="text-xs text-[#8A9BBA]">of {totals.venues}</span>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#0E1523]" aria-hidden="true">
            <div className="h-full rounded-full bg-[#7FE7F2]" style={{ width: `${verifiedPct}%` }} />
          </div>
          <p className={sub}>Checked by the league. The rest are community-edited.</p>
        </dd>
      </div>
    </dl>
  );
}
