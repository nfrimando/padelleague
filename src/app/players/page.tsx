"use client";

import { useMemo, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import PlayerSearchBox from "@/components/PlayerSearchBox";
import PlayerDiscoveryCard from "@/components/PlayerDiscoveryCard";
import { usePlayers } from "@/lib/usePlayers";
import { usePlayerCards } from "@/lib/usePlayerCards";
import { usePlayerSearch } from "@/lib/usePlayerSearch";

const PAGE_SIZE = 30;

/**
 * Every player, most recently active first, with live search. Two requests:
 * players (public columns, plus the cached member directory) and the
 * `get_player_cards` RPC (~8 KB gzipped for everyone, cached per session). Names/photos follow the privacy rule
 * (src/lib/playerPrivacy.ts): visitors see nicknames and initials.
 */
export default function PlayersPage() {
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const { players, loading } = usePlayers();
  const { cards, loading: loadingStats } = usePlayerCards();
  const playersById = useMemo(
    () => new Map(players.map((p) => [String(p.player_id), p])),
    [players],
  );

  // Most recent match first; players who never played go last, by name.
  const sortedPlayers = useMemo(() => {
    const lastPlayed = (id: string | number) =>
      cards.get(String(id))?.lastMatchDate ?? "";
    return [...players].sort((a, b) => {
      const byDate = lastPlayed(b.player_id).localeCompare(lastPlayed(a.player_id));
      return byDate !== 0 ? byDate : a.name.localeCompare(b.name);
    });
  }, [players, cards]);

  const searchResults = usePlayerSearch(sortedPlayers, search);
  const isSearching = search.trim().length > 0;
  const listed = isSearching ? searchResults : sortedPlayers;
  const visible = listed.slice(0, visibleCount);

  const updateSearch = (value: string) => {
    setSearch(value);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader />
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white">
            Players
          </h1>
          <div className="mt-3">
            <PlayerSearchBox
              value={search}
              suggestions={searchResults}
              showSuggestions={false}
              selectedPlayerName={null}
              placeholder="Search players by name or nickname..."
              onValueChange={updateSearch}
              onClear={() => updateSearch("")}
              onSelectPlayer={(player) => updateSearch(String(player.name || ""))}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {loading
              ? "Loading players…"
              : isSearching
                ? `${listed.length} result${listed.length === 1 ? "" : "s"}`
                : `${listed.length} players · most recently active first`}
          </p>
        </div>

        <div className="relative min-h-[200px]">
          {loading && players.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : visible.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {visible.map((player) => {
                const id = String(player.player_id);
                const stats = cards.get(id) ?? null;
                const partner = stats?.topPartnerId
                  ? playersById.get(stats.topPartnerId)
                  : undefined;
                return (
                  <PlayerDiscoveryCard
                    key={id}
                    player={player}
                    href={`/players/${encodeURIComponent(id)}`}
                    stats={stats}
                    loadingStats={loadingStats}
                    partnerName={partner ? partner.nickname || partner.name : null}
                  />
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">
              {isSearching ? "No players matched your search." : "No players found."}
            </div>
          )}
        </div>

        {visible.length < listed.length && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              className="rounded-full border border-[#687FA3]/20 bg-[#162032] px-5 py-2 text-xs font-black uppercase tracking-[0.2em] text-[#687FA3] transition-colors hover:border-[#00C8DC]/40 hover:text-[#00C8DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
            >
              Show more ({listed.length - visible.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
