"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import MatchCard from "@/components/MatchCard";
import { useMatchDetails } from "@/lib/useMatchIndex";
import {
  groupByDay,
  parseYmd,
  upcoming,
  type IndexedMatch,
} from "@/lib/matchIndex";
import type { MatchWithTeams } from "@/lib/types";

const PAGE_SIZE = 20;

/** "Today", "Yesterday", or "Sat, Dec 20" (+ year when not this year). */
export function dayHeading(date: string, today: string): string {
  if (date === today) return "Today";
  const d = parseYmd(date);
  const t = parseYmd(today);
  const diff = Math.round((t.getTime() - d.getTime()) / 86_400_000);
  if (diff === 1) return "Yesterday";
  if (diff === -1) return "Tomorrow";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== t.getFullYear() ? { year: "numeric" } : {}),
  });
}

export function venuesOf(matches: Array<{ venue: string | null }>): string {
  return Array.from(new Set(matches.map((m) => m.venue?.trim()).filter(Boolean))).join(", ");
}

export function MatchCardSkeleton() {
  return (
    <div className="h-[132px] rounded-2xl border border-[#687FA3]/10 bg-[#162032]/50 animate-pulse" />
  );
}

/** Day heading: "Sat, Dec 20 · 4 matches · venue". */
export function DayHeader({
  label,
  matches,
  sticky,
  top,
}: {
  label: string;
  matches: Array<{ venue: string | null }>;
  sticky?: boolean;
  top?: number;
}) {
  const venues = venuesOf(matches);
  return (
    <div
      className={`${sticky ? "sticky z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 bg-[#0E1523]/90 backdrop-blur" : ""} flex items-baseline gap-2 py-2.5`}
      style={sticky ? { top } : undefined}
    >
      <h2 className="shrink-0 text-sm font-black uppercase italic tracking-tight text-white">
        {label}
      </h2>
      <span className="min-w-0 truncate text-[11px] font-semibold text-[#687FA3]">
        {matches.length} match{matches.length === 1 ? "" : "es"}
        {venues && ` · ${venues}`}
      </span>
    </div>
  );
}

/** Height of the sticky site header, so day headers stick right below it. */
function useNavHeight() {
  const [height, setHeight] = useState(64);
  useEffect(() => {
    const nav = document.querySelector("nav");
    if (!nav) return;
    const update = () => setHeight(nav.getBoundingClientRect().height);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);
  return height;
}

/**
 * Every filtered match, newest first, grouped by day under sticky headers;
 * upcoming (scheduled) matches pinned on top. Loads card data 20 at a time as
 * you scroll. Remount it (via `key`) when the filter changes.
 */
export default function MatchFeed({
  matches,
  today,
  seasonLabel,
  highlightPlayerId,
  onClearFilters,
  hasFilters,
}: {
  matches: IndexedMatch[];
  today: string;
  seasonLabel: (eventId: number | null) => string | undefined;
  highlightPlayerId?: string;
  onClearFilters: () => void;
  hasFilters: boolean;
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const navHeight = useNavHeight();

  const pinned = useMemo(() => upcoming(matches, today), [matches, today]);
  const rest = useMemo(() => {
    const pinnedIds = new Set(pinned.map((m) => m.match_id));
    return matches.filter((m) => !pinnedIds.has(m.match_id));
  }, [matches, pinned]);
  const visible = useMemo(() => rest.slice(0, visibleCount), [rest, visibleCount]);
  const hasMore = visible.length < rest.length;

  const ids = useMemo(
    () => [...pinned, ...visible].map((m) => m.match_id),
    [pinned, visible],
  );
  const { matches: details, loading, error } = useMatchDetails(ids);
  const byId = useMemo(
    () => new Map(details.map((m) => [Number(m.match_id), m])),
    [details],
  );

  // Load the next page when the sentinel nears the viewport.
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((n) => n + PAGE_SIZE);
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading]);

  const renderCard = (row: IndexedMatch) => {
    const match: MatchWithTeams | undefined = byId.get(row.match_id);
    if (!match) return <MatchCardSkeleton key={row.match_id} />;
    return (
      <MatchCard
        key={row.match_id}
        match={match}
        seasonLabel={seasonLabel(match.event_id)}
        highlightPlayerId={highlightPlayerId}
      />
    );
  };

  if (matches.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">
        {hasFilters ? (
          <>
            No matches for these filters.{" "}
            <button
              type="button"
              onClick={onClearFilters}
              className="font-bold text-[#00C8DC] hover:text-white"
            >
              Clear filters
            </button>
          </>
        ) : (
          "No matches yet."
        )}
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-2xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {pinned.length > 0 && (
        <section className="mb-8">
          <div className="mb-3 inline-block rounded-full bg-sky-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-sky-300">
            Upcoming
          </div>
          <div className="space-y-3">{pinned.map(renderCard)}</div>
        </section>
      )}

      {groupByDay(visible).map((group) => (
        <section key={group.date ?? "undated"} className="mb-4">
          <DayHeader
            label={group.date ? dayHeading(group.date, today) : "Undated"}
            matches={group.matches}
            sticky
            top={navHeight}
          />
          <div className="space-y-3">{group.matches.map(renderCard)}</div>
        </section>
      ))}

      {hasMore && (
        <div ref={sentinelRef} className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            disabled={loading}
            className="rounded-full border border-[#687FA3]/20 bg-[#162032] px-5 py-2 text-xs font-black uppercase tracking-[0.2em] text-[#687FA3] transition-colors hover:border-[#00C8DC]/40 hover:text-[#00C8DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Loading…" : `Load more (${rest.length - visible.length})`}
          </button>
        </div>
      )}
    </div>
  );
}
