"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import PlayerDiscoveryCard from "@/components/PlayerDiscoveryCard";
import { usePlayers } from "@/lib/usePlayers";
import { usePlayerCards } from "@/lib/usePlayerCards";
import { usePlayerSearch } from "@/lib/usePlayerSearch";
import { replaceParams } from "@/lib/urlParams";
import PlayersToolbar from "./PlayersToolbar";
import PlayerPodium from "./PlayerPodium";
import {
  DEFAULT_SORT,
  parseSortKey,
  sortLabel,
  sortPlayers,
  sortValue,
  WINRATE_MIN_MATCHES,
  type PlayerSortKey,
} from "./playerSort";

const PAGE_SIZE = 30;

/**
 * Every player as a card, with search and sort (`?q=`, `?sort=`). This page
 * replaced the old /leaderboard, which redirects to `?sort=rating`.
 *
 * Two requests: players (public columns, plus the cached member directory) and
 * the `get_player_cards` RPC (~8 KB gzipped for everyone, cached per session).
 * Names/photos follow the privacy rule (src/lib/playerPrivacy.ts): visitors see
 * nicknames and initials.
 */
export default function PlayersPage() {
  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader />
      <Suspense fallback={<Spinner />}>
        <PlayersBrowser />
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

function PlayersBrowser() {
  const searchParams = useSearchParams();
  const sort = parseSortKey(searchParams.get("sort"));
  // Search text is local so typing never waits on the URL; the URL mirrors it.
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const { players, loading } = usePlayers();
  const { cards, loading: loadingStats } = usePlayerCards();
  const playersById = useMemo(
    () => new Map(players.map((p) => [String(p.player_id), p])),
    [players],
  );

  const sortedPlayers = useMemo(
    () => sortPlayers(players, cards, sort),
    [players, cards, sort],
  );

  const searchResults = usePlayerSearch(sortedPlayers, search);
  const isSearching = search.trim().length > 0;
  const listed = isSearching ? searchResults : sortedPlayers;
  const highlight = sort === "active" ? undefined : sort;

  // Any real sort (not while searching) puts its top three on a podium, as
  // long as all three actually have a value for that sort.
  const podium = useMemo(() => {
    if (!highlight || isSearching || loadingStats) return null;
    const top = listed.slice(0, 3).flatMap((player) => {
      const stats = cards.get(String(player.player_id));
      const value = stats ? sortValue(highlight, stats) : null;
      // On fire needs an actual gain to stand on the podium.
      const qualifies =
        highlight === "hot"
          ? typeof value === "number" && value > 0
          : value !== null;
      return stats && qualifies ? [{ player, stats }] : [];
    });
    return top.length === 3 ? top : null;
  }, [highlight, isSearching, loadingStats, listed, cards]);

  const rest = podium ? listed.slice(3) : listed;
  const visible = rest.slice(0, visibleCount);

  const updateSearch = (value: string) => {
    setSearch(value);
    setVisibleCount(PAGE_SIZE);
    replaceParams(searchParams, { q: value.trim() ? value : null });
  };

  const updateSort = (key: PlayerSortKey) => {
    setVisibleCount(PAGE_SIZE);
    replaceParams(searchParams, { sort: key === DEFAULT_SORT ? null : key });
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6">
        <PlayersToolbar
          query={search}
          onQueryChange={updateSearch}
          sort={sort}
          onSortChange={updateSort}
        />
        <p className="mt-2 text-xs text-slate-500">
          {loading
            ? "Loading players…"
            : isSearching
              ? `${listed.length} result${listed.length === 1 ? "" : "s"} for “${search.trim()}”`
              : `${listed.length} players · ${sortLabel(sort).toLowerCase()}`}
          {sort === "winrate" && !loading && (
            <span className="text-slate-600">
              {" "}
              · {WINRATE_MIN_MATCHES}+ matches to qualify
            </span>
          )}
        </p>
      </div>

      <div className="relative min-h-[200px]">
        {loading && players.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : listed.length > 0 ? (
          // Keyed by sort so the cards deal in again in their new order.
          <div key={sort}>
            {podium && highlight && (
              <PlayerPodium entries={podium} sort={highlight} />
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {visible.map((player, index) => {
                const id = String(player.player_id);
                const stats = cards.get(id) ?? null;
                const partner = stats?.topPartnerId
                  ? playersById.get(stats.topPartnerId)
                  : undefined;
                return (
                  <div
                    key={id}
                    className="grid motion-safe:animate-card-in"
                    style={{
                      animationDelay: `${(podium ? 3 : 0) * 60 + Math.min(index, 12) * 25}ms`,
                    }}
                  >
                    <PlayerDiscoveryCard
                      player={player}
                      href={`/players/${encodeURIComponent(id)}`}
                      stats={stats}
                      loadingStats={loadingStats}
                      partnerName={
                        partner ? partner.nickname || partner.name : null
                      }
                      highlight={highlight}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">
            {isSearching
              ? "No players matched your search."
              : "No players found."}
          </div>
        )}
      </div>

      {visible.length < rest.length && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="rounded-full border border-[#687FA3]/20 bg-[#162032] px-5 py-2 text-xs font-black uppercase tracking-[0.2em] text-[#687FA3] transition-colors hover:border-[#00C8DC]/40 hover:text-[#00C8DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
          >
            Show more ({rest.length - visible.length})
          </button>
        </div>
      )}
    </div>
  );
}
