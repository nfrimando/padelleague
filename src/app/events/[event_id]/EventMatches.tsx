"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import MatchCard from "@/components/MatchCard";
import { useMatchDetails } from "@/lib/useMatchIndex";
import { MatchCardSkeleton } from "@/app/matches/MatchFeed";

/** The latest few matches of the event, and a link to all of them on /matches. */
export default function EventMatches({
  eventId,
  matchIds,
  total,
  label,
}: {
  eventId: number;
  /** Latest first; already limited to what's shown. */
  matchIds: number[];
  total: number;
  label: string;
}) {
  const { matches, loading } = useMatchDetails(matchIds);

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
          Latest matches
        </h2>
        <Link
          href={`/matches?event=${eventId}&view=feed`}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#00C8DC] transition-colors hover:text-white"
        >
          All {total} matches
          <ArrowRight size={13} />
        </Link>
      </div>
      <div className="space-y-3">
        {loading && matches.length === 0
          ? matchIds.slice(0, 3).map((id) => <MatchCardSkeleton key={id} />)
          : matches.map((m) => <MatchCard key={m.match_id} match={m} seasonLabel={label} />)}
      </div>
    </section>
  );
}
