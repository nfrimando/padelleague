"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import MatchCard from "@/components/MatchCard";
import MatchFiltersCard from "@/components/MatchFiltersCard";
import { formatEventOptionLabel } from "@/lib/eventLabels";
import { ALL_MATCH_FILTER, getEventsFromMatches } from "@/lib/matches";
import { useEventMap } from "@/lib/useEventMap";
import type { MatchWithTeams } from "@/lib/types";

const PAGE_SIZE = 15;

type EventFilter = number | typeof ALL_MATCH_FILTER;

function parseEventParam(value: string | null): EventFilter {
  if (!value || value === ALL_MATCH_FILTER) return ALL_MATCH_FILTER;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? ALL_MATCH_FILTER : parsed;
}

type Props = {
  playerId: string;
  matches: MatchWithTeams[];
  loading: boolean;
};

/**
 * The player's matches with event/type filters (kept in `?event=&type=`) and
 * infinite scroll. All matches are already loaded; scrolling only reveals more.
 */
export default function MatchHistory({ playerId, matches, loading }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  // URL is the source of truth for filters (`season` is a legacy alias).
  const params = new URLSearchParams(searchParamsString);
  const eventFilter = parseEventParam(params.get("event") ?? params.get("season"));
  const typeParam = params.get("type");
  const typeFilter =
    typeParam && typeParam !== ALL_MATCH_FILTER ? typeParam : ALL_MATCH_FILTER;

  const setFilter = (key: "event" | "type", value: string) => {
    const next = new URLSearchParams(searchParamsString);
    next.delete("season");
    if (value === ALL_MATCH_FILTER) next.delete(key);
    else next.set(key, value);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const { eventMap, events } = useEventMap();

  const filtered = useMemo(
    () =>
      matches.filter((match) => {
        if (match.status === "cancelled") return false;
        if (
          eventFilter !== ALL_MATCH_FILTER &&
          match.event_id != null &&
          match.event_id !== eventFilter
        )
          return false;
        if (typeFilter !== ALL_MATCH_FILTER && match.type !== typeFilter)
          return false;
        return true;
      }),
    [matches, eventFilter, typeFilter],
  );

  const eventOptions = useMemo(() => {
    const rowsById = new Map(events.map((e) => [Number(e.event_id), e] as const));
    const startOf = (id: number) => {
      const parsed = Date.parse(rowsById.get(id)?.start_date ?? "");
      return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
    };
    return [...getEventsFromMatches(matches)]
      .sort((a, b) => startOf(b) - startOf(a) || b - a)
      .map((id) => ({
        id,
        label: formatEventOptionLabel(
          rowsById.get(id) ?? {
            event_id: id,
            name: eventMap[id] ?? null,
            start_date: null,
            end_date: null,
          },
        ),
      }));
  }, [matches, events, eventMap]);

  // Reveal PAGE_SIZE more when the sentinel scrolls into view. The count
  // resets when the filters or player change.
  const filterKey = `${playerId}|${String(eventFilter)}|${typeFilter}`;
  const [paging, setPaging] = useState({ key: filterKey, count: PAGE_SIZE });
  const visibleCount = paging.key === filterKey ? paging.count : PAGE_SIZE;
  const hasMore = visibleCount < filtered.length;

  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPaging({ key: filterKey, count: visibleCount + PAGE_SIZE });
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, filterKey, visibleCount]);

  return (
    <div className="px-4 sm:px-6">
      <div className="mb-4">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#687FA3] mb-3">
          Match History
        </p>
        <MatchFiltersCard
          eventFilter={eventFilter}
          events={eventOptions}
          selectedTypeFilter={typeFilter}
          onEventChange={(value) => setFilter("event", String(value))}
          onTypeChange={(value) => setFilter("type", value)}
          variant="dark"
        />
      </div>

      <div className="relative min-h-[180px]">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="text-center py-12 text-[#687FA3] text-sm">
            No matches found for the selected filters.
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className="space-y-4">
            {filtered.slice(0, visibleCount).map((match) => (
              <MatchCard
                key={match.match_id}
                match={match}
                highlightPlayerId={playerId}
                seasonLabel={
                  match.event_id != null
                    ? (eventMap[match.event_id] ?? undefined)
                    : undefined
                }
              />
            ))}

            {hasMore && <div ref={sentinelRef} className="h-4" />}

            {!hasMore && filtered.length > PAGE_SIZE && (
              <p className="text-center text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3] py-4">
                All {filtered.length} matches loaded
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
