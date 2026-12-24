"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Stamp } from "lucide-react";
import { clubIdIndex } from "@/lib/courts/assemble";
import { usePlayerVenueRecords } from "@/lib/courts/usePlayerVenueRecords";
import type { Venue } from "@/lib/courts/types";

/** "Your courts passport": the clubs a signed-in member has played league matches at. */
export default function CourtsPassport({ venues }: { venues: Venue[] }) {
  const clubOf = useMemo(() => clubIdIndex(venues), [venues]);
  const { records, playerId } = usePlayerVenueRecords(clubOf);
  if (!playerId || records.length === 0) return null;
  const names = new Map(venues.map((v) => [v.venue_id, v.name]));
  const leagueVenues = venues.filter((v) => (v.league?.matches ?? 0) > 0).length;

  return (
    <section
      aria-label="Your courts passport"
      className="mb-4 overflow-hidden rounded-2xl border border-[#00C8DC]/20 bg-[linear-gradient(110deg,rgba(0,200,220,0.10),rgba(18,27,44,0.6)_60%)] p-3.5 motion-safe:animate-card-in"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em] text-[#00C8DC]">
          <Stamp className="h-3.5 w-3.5" aria-hidden="true" /> Your courts passport
        </h2>
        <p className="text-xs text-[#8A9BBA]">
          You&apos;ve played at <span className="font-bold text-white">{records.length}</span> of {leagueVenues} league clubs
        </p>
      </div>
      <ul className="mt-2.5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {records.map((r) => (
          <li key={r.venueId} className="shrink-0">
            <Link
              href={`/courts/${r.venueId}`}
              className="flex flex-col rounded-xl border border-dashed border-[#00C8DC]/35 bg-[#0E1523]/70 px-3 py-1.5 transition-colors hover:border-[#00C8DC] hover:bg-[#0E1523]"
            >
              <span className="max-w-[11rem] truncate text-xs font-bold text-white">{names.get(r.venueId) ?? r.venueId}</span>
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
