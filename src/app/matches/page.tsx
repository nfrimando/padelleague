"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { useEventMap } from "@/lib/useEventMap";
import { usePlayers } from "@/lib/usePlayers";
import { useMatchIndex, usePlayerMatchIndex } from "@/lib/useMatchIndex";
import {
  EMPTY_FILTER,
  filterIndex,
  headToHead,
  ymd,
  type MatchFilter,
} from "@/lib/matchIndex";
import { replaceParams } from "@/lib/urlParams";
import type { Player } from "@/lib/types";
import MatchesToolbar, { ActiveFilterChips } from "./MatchesToolbar";
import MatchFilters, { playerDisplayName, type EventOption } from "./MatchFilters";
import MatchFeed, { MatchCardSkeleton } from "./MatchFeed";
import MatchCalendar from "./MatchCalendar";
import {
  activeFilterCount,
  filterParams,
  parseDay,
  parseFilter,
  parseMonth,
  parseView,
  type MatchesView,
} from "./matchParams";

/**
 * Every match, as a month heat calendar (default) or a day-grouped feed, with event,
 * type and player filters (`?view=`, `?event=`, `?type=`, `?players=`,
 * `?month=`, `?day=`).
 *
 * Data: one cached light index of every match (src/lib/useMatchIndex.ts) for
 * filtering and counts; card data is loaded only for what's on screen. Names
 * and photos follow the privacy rule (src/lib/playerPrivacy.ts).
 */
export default function MatchesPage() {
  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader activePath="/matches" />
      <Suspense fallback={<Spinner />}>
        <MatchesBrowser />
      </Suspense>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex min-h-[200px] items-center justify-center">
      <div className="w-6 h-6 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function MatchesBrowser() {
  const searchParams = useSearchParams();
  const view = parseView(searchParams);
  const filter = useMemo(() => parseFilter(searchParams), [searchParams]);
  const month = parseMonth(searchParams);
  const day = parseDay(searchParams);
  const filterKey = JSON.stringify(filter);
  const [today] = useState(() => ymd(new Date()));

  const { matches: index, loading, error } = useMatchIndex();
  const { playerIndex, loading: playerIndexLoading } = usePlayerMatchIndex(
    filter.playerIds.length > 0,
  );
  const { eventMap } = useEventMap();

  // Players are only needed for the picker and the chips: load them once
  // either is shown.
  const [wantPlayers, setWantPlayers] = useState(filter.playerIds.length > 0);
  const { players, loading: playersLoading } = usePlayers({ enabled: wantPlayers });
  const playersById = useMemo(
    () => new Map<string, Player>(players.map((p) => [String(p.player_id), p])),
    [players],
  );

  const filtered = useMemo(
    () => filterIndex(index, filter, playerIndex),
    [index, filter, playerIndex],
  );
  const pending = loading || (filter.playerIds.length > 0 && playerIndexLoading);

  const events = useMemo<EventOption[]>(() => {
    const ids = Array.from(
      new Set(index.flatMap((m) => (m.event_id !== null ? [m.event_id] : []))),
    ).sort((a, b) => b - a);
    return ids.map((id) => ({ id, label: eventMap[id] ?? `Event ${id}` }));
  }, [index, eventMap]);

  // The chip shows the match labels (e.g. "Padel 300"); the ids are from /courts links.
  const venueLabel = useCallback(
    (venueIds: string) =>
      venueIds
        .split(",")
        .map((id) => index.find((m) => m.venue_id === id)?.venue ?? id)
        .join(" / "),
    [index],
  );

  const seasonLabel = useCallback(
    (eventId: number | null) => (eventId !== null ? eventMap[eventId] : undefined),
    [eventMap],
  );

  const setFilter = (next: MatchFilter) => replaceParams(searchParams, filterParams(next));
  const clearFilters = () => setFilter(EMPTY_FILTER);
  const setView = (next: MatchesView) =>
    replaceParams(searchParams, { view: next === "feed" ? "feed" : null });
  const selectDay = (nextMonth: string, nextDay: string | null) =>
    replaceParams(searchParams, { month: nextMonth, day: nextDay });

  const playerName = (id: string) =>
    playersLoading && !playersById.has(id) ? "…" : playerDisplayName(playersById.get(id));
  const hasFilters = activeFilterCount(filter) > 0;

  const h2h =
    filter.playerIds.length === 2 && playerIndex
      ? headToHead(filtered, playerIndex, filter.playerIds[0], filter.playerIds[1])
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-4">
        <MatchesToolbar
          view={view}
          onViewChange={setView}
          filter={filter}
          onFiltersOpen={() => setWantPlayers(true)}
          onClearFilters={clearFilters}
          filters={
            <MatchFilters
              filter={filter}
              onChange={setFilter}
              events={events}
              players={players}
              playersById={playersById}
              playersLoading={playersLoading}
            />
          }
        />
        <ActiveFilterChips
          filter={filter}
          eventLabel={(id) => eventMap[id] ?? `Event ${id}`}
          playerLabel={playerName}
          venueLabel={venueLabel}
          onChange={setFilter}
        />
        <p className="mt-2 text-xs text-slate-500">
          {pending
            ? "Loading matches…"
            : `${filtered.length} match${filtered.length === 1 ? "" : "es"}${hasFilters ? " found" : ""}`}
        </p>
      </div>

      {h2h && (
        <HeadToHeadCard
          a={playerName(filter.playerIds[0])}
          b={playerName(filter.playerIds[1])}
          record={h2h}
        />
      )}

      {error ? (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      ) : pending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <MatchCardSkeleton key={i} />
          ))}
        </div>
      ) : view === "calendar" ? (
        <MatchCalendar
          matches={filtered}
          today={today}
          month={month}
          day={day}
          onSelect={selectDay}
          seasonLabel={seasonLabel}
          highlightPlayerId={filter.playerIds[0]}
        />
      ) : (
        <MatchFeed
          key={filterKey}
          matches={filtered}
          today={today}
          seasonLabel={seasonLabel}
          highlightPlayerId={filter.playerIds[0]}
          hasFilters={hasFilters}
          onClearFilters={clearFilters}
        />
      )}
    </div>
  );
}

function HeadToHeadCard({
  a,
  b,
  record,
}: {
  a: string;
  b: string;
  record: ReturnType<typeof headToHead>;
}) {
  const together = record.togetherWins + record.togetherLosses;
  const against = record.aWins + record.bWins;
  return (
    <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-4">
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
          Head to head
        </div>
        {against > 0 ? (
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-black text-white">{a}</span>
            <span className="shrink-0 text-2xl font-black italic tabular-nums tracking-tighter">
              <span className={record.aWins >= record.bWins ? "text-[#00C8DC]" : "text-[#687FA3]"}>
                {record.aWins}
              </span>
              <span className="mx-1.5 text-[#687FA3]/50">–</span>
              <span className={record.bWins >= record.aWins ? "text-[#00C8DC]" : "text-[#687FA3]"}>
                {record.bWins}
              </span>
            </span>
            <span className="min-w-0 truncate text-right text-sm font-black text-white">{b}</span>
          </div>
        ) : (
          <p className="mt-2 text-sm text-[#687FA3]">Never faced each other.</p>
        )}
      </div>
      <div className="rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-4">
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
          As partners
        </div>
        {together > 0 ? (
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black italic tabular-nums tracking-tighter text-white">
              {record.togetherWins}W <span className="text-[#687FA3]">{record.togetherLosses}L</span>
            </span>
            <span className="text-xs font-semibold text-[#687FA3]">
              {Math.round((record.togetherWins / together) * 100)}% win rate
            </span>
          </div>
        ) : (
          <p className="mt-2 text-sm text-[#687FA3]">Never played together.</p>
        )}
      </div>
    </div>
  );
}
