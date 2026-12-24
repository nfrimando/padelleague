"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import MatchCard from "@/components/MatchCard";
import { useEventMap } from "@/lib/useEventMap";
import type { MatchWithTeams } from "@/lib/types";

const RECENT = 5;

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type Props = {
  playerId: string;
  /** Every match the player is in, newest first. */
  matches: MatchWithTeams[];
  loading: boolean;
};

function Heading({ children }: { children: React.ReactNode }) {
  return <p className="px-4 sm:px-0 text-[10px] font-black uppercase tracking-[0.3em] text-[#687FA3]">{children}</p>;
}

/** My upcoming matches (soonest first), then the latest results. */
export default function MyMatches({ playerId, matches, loading }: Props) {
  const { eventMap } = useEventMap();
  const { upcoming, recent } = useMemo(() => {
    const today = localToday();
    return {
      upcoming: matches
        .filter((m) => m.status === "scheduled" && (m.date_local ?? "") >= today)
        .reverse(),
      recent: matches.filter((m) => m.status === "completed").slice(0, RECENT),
    };
  }, [matches]);

  const card = (m: MatchWithTeams) => (
    <MatchCard
      key={m.match_id}
      match={m}
      highlightPlayerId={playerId}
      seasonLabel={m.event_id != null ? eventMap[m.event_id] : undefined}
    />
  );

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <div key={i} className="h-36 bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-2xl animate-pulse" />
        ))}
      </div>
    );
  }

  if (upcoming.length === 0 && recent.length === 0) {
    return (
      <p className="px-4 sm:px-0 text-sm text-[#687FA3]">
        No matches yet. Your results will show here once an admin records them.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {upcoming.length > 0 && (
        <div className="space-y-3">
          <Heading>Up next</Heading>
          {upcoming.map(card)}
        </div>
      )}
      {recent.length > 0 && (
        <div className="space-y-3">
          <Heading>Latest results</Heading>
          {recent.map(card)}
        </div>
      )}
      <Link
        href={`/matches?view=feed&players=${encodeURIComponent(playerId)}`}
        className="mx-4 sm:mx-0 inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-widest text-[#687FA3] hover:text-[#00C8DC] transition-colors"
      >
        All my matches <ChevronRight size={12} />
      </Link>
    </div>
  );
}
