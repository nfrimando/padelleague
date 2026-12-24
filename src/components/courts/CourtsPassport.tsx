"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Home, Stamp } from "lucide-react";
import { usePlayerVenueRecords } from "@/lib/courts/usePlayerVenueRecords";

type Props = {
  /** Club id → club name. */
  names: Map<string, string>;
  /** Venue/site id → club id, so a club's sites count under the club. */
  clubOf: Map<string, string>;
  /** How many clubs have hosted league matches (the "of M"). */
  leagueClubs: number;
  /** Shown instead of nothing when the member hasn't played at a linked club. */
  empty?: ReactNode;
  /** `slim`: one scrolling row (above the /courts map). `card` (default): the full card. */
  variant?: "card" | "slim";
};

/**
 * "Your courts passport": the clubs a signed-in member has played league matches at,
 * with W–L per club. The most played one is marked as the home court.
 */
export default function CourtsPassport({ names, clubOf, leagueClubs, empty = null, variant = "card" }: Props) {
  const { records, playerId, loading } = usePlayerVenueRecords(clubOf);
  if (!playerId || loading) return null;
  if (records.length === 0) return <>{empty}</>;

  if (variant === "slim") {
    return (
      <section aria-label="Your courts passport" className="flex items-center gap-2 motion-safe:animate-card-in">
        <p
          className="flex shrink-0 items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.15em] text-[#00C8DC]"
          title={`Your courts passport: you've played at ${records.length}${leagueClubs > 0 ? ` of ${leagueClubs}` : ""} league clubs`}
        >
          <Stamp className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="tabular-nums">
            {records.length}
            {leagueClubs > 0 ? `/${leagueClubs}` : ""}
          </span>
        </p>
        <ul className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {records.map((r, i) => (
            <li key={r.venueId} className="shrink-0">
              <Link
                href={`/courts/${r.venueId}`}
                title={`${r.matches} played · ${r.wins}–${r.losses}`}
                className="flex items-center gap-1 rounded-full border border-dashed border-[#00C8DC]/35 bg-[#0E1523]/70 px-2.5 py-1 text-[11px] transition-colors hover:border-[#00C8DC]"
              >
                {i === 0 && records.length > 1 && <Home className="h-3 w-3 shrink-0 text-[#00C8DC]" aria-label="Home court" />}
                <span className="max-w-[9rem] truncate font-bold text-white">{names.get(r.venueId) ?? r.venueId}</span>
                <span className="tabular-nums text-[#8A9BBA]">{r.wins}–{r.losses}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section
      aria-label="Your courts passport"
      className="overflow-hidden rounded-2xl border border-[#00C8DC]/20 bg-[linear-gradient(110deg,rgba(0,200,220,0.10),rgba(18,27,44,0.6)_60%)] p-3.5 motion-safe:animate-card-in"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em] text-[#00C8DC]">
          <Stamp className="h-3.5 w-3.5" aria-hidden="true" /> Your courts passport
        </h2>
        <p className="text-xs text-[#8A9BBA]">
          You&apos;ve played at <span className="font-bold text-white">{records.length}</span>
          {leagueClubs > 0 ? ` of ${leagueClubs}` : ""} league clubs
        </p>
      </div>
      <ul className="mt-2.5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {records.map((r, i) => (
          <li key={r.venueId} className="shrink-0">
            <Link
              href={`/courts/${r.venueId}`}
              className="flex flex-col rounded-xl border border-dashed border-[#00C8DC]/35 bg-[#0E1523]/70 px-3 py-1.5 transition-colors hover:border-[#00C8DC] hover:bg-[#0E1523]"
            >
              <span className="flex max-w-[11rem] items-center gap-1 truncate text-xs font-bold text-white">
                {i === 0 && records.length > 1 && <Home className="h-3 w-3 shrink-0 text-[#00C8DC]" aria-label="Home court" />}
                <span className="truncate">{names.get(r.venueId) ?? r.venueId}</span>
              </span>
              <span className="text-[11px] tabular-nums text-[#8A9BBA]">
                {r.matches} played · {r.wins}–{r.losses}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
