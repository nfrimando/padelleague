"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import PlayerCard from "@/components/PlayerCard";
import LadderOptInBanner from "@/components/LadderOptInBanner";
import LadderQueuePanel from "@/components/LadderQueuePanel";
import { LADDER_ROULETTE_ENABLED } from "@/lib/ladder/ladderQueueShared";
import { overlayPlayerIdentitiesDeep } from "@/lib/playerPrivacy";
import { usePlayerDirectory } from "@/lib/usePlayerDirectory";
import LadderResultsPanel from "@/components/LadderResultsPanel";
import LadderDuoView from "@/components/LadderDuoView";
import { tierIconSrc, StarBadge, CushionBadge } from "@/components/LadderTierBadge";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import { supabase } from "@/lib/supabase";
import { describeLadderEvent } from "@/lib/ladderEventDisplay";
import type {
  LadderCompletedCycle,
  LadderCycleResult,
  LadderPendingMatch,
  LadderPlayer,
  LadderTier,
} from "@/lib/ladderData";
import type { LadderDuoPageData } from "@/lib/ladderDuoData";

function OptedInDot() {
  return (
    <span
      title="In the roulette draw"
      className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
    />
  );
}

function pendingMatchTeamLabel(team: LadderPendingMatch["team1"]): string {
  const label = (p: LadderPendingMatch["team1"][number]) => p.nickname || p.name;
  return `${label(team[0])} & ${label(team[1])}`;
}

// Compact fixed-width card for the top-of-page horizontal ladder matches strip. Shows a
// tier icon since this strip spans all tiers, unlike the old per-tier list this replaces.
function LadderMatchScrollCard({
  match,
  tierName,
}: {
  match: LadderPendingMatch;
  tierName: string;
}) {
  return (
    <div className="shrink-0 w-56 flex flex-col gap-1.5 rounded-lg border border-[#162032] bg-[#0f1729] px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#687FA3]">
          <img
            src={tierIconSrc(tierName)}
            alt=""
            className="w-3.5 h-3.5 object-contain shrink-0"
          />
          {tierName}
        </span>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
            match.status === "scheduled"
              ? "bg-blue-500/10 text-blue-300"
              : "bg-amber-500/10 text-amber-300"
          }`}
        >
          {match.status}
        </span>
      </div>
      <p className="text-sm text-[#e2e8f0] leading-snug">
        {pendingMatchTeamLabel(match.team1)}
        <span className="text-[#687FA3]"> vs </span>
        {pendingMatchTeamLabel(match.team2)}
      </p>
      <p className="text-[10px] text-[#687FA3]/70">
        {match.status === "scheduled" ? (
          <>
            {match.dateLocal ?? "date TBD"}
            {match.timeLocal ? ` at ${match.timeLocal}` : ""}
            {match.venue ? ` · ${match.venue}` : ""}
          </>
        ) : (
          "Not yet scheduled"
        )}
      </p>
    </div>
  );
}

type LadderViewProps = {
  hasActiveCycle: boolean;
  activeCycle: { id: number; label: string } | null;
  activeCycleStatus: string | null;
  tiers: LadderTier[];
  groupedPlayers: Record<number, LadderPlayer[]>;
  pendingMatchesByTier: Record<number, LadderPendingMatch[]>;
  completedCycles: LadderCompletedCycle[];
  resultsByCycle: Record<number, LadderCycleResult[]>;
  duo: LadderDuoPageData;
};

function LadderViewContent({
  hasActiveCycle,
  activeCycle,
  activeCycleStatus,
  tiers,
  groupedPlayers,
  pendingMatchesByTier,
  completedCycles,
  resultsByCycle,
  duo,
}: LadderViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { player: currentPlayer, isLinked } = useCurrentPlayer();

  const [localGroupedPlayers, setLocalGroupedPlayers] = useState(groupedPlayers);
  useEffect(() => {
    setLocalGroupedPlayers(groupedPlayers);
  }, [groupedPlayers]);

  const [optIn, setOptIn] = useState(false);
  const [savingOptIn, setSavingOptIn] = useState(false);
  useEffect(() => {
    setOptIn(currentPlayer?.is_ladder_opt_in ?? false);
  }, [currentPlayer?.is_ladder_opt_in]);

  // The viewer's own tier + stars for the status banner, derived from data already loaded
  // rather than a fresh query — so the optimistic opt-in patch keeps banner and list in sync.
  // null when the viewer isn't in the (120s-cached) payload yet; the banner just omits the chip.
  const myStanding = useMemo(() => {
    if (!currentPlayer) return null;
    const meId = String(currentPlayer.player_id);
    for (const tier of tiers) {
      const me = (localGroupedPlayers[tier.id] ?? []).find(
        (p) => p.player_id === meId,
      );
      if (me) return { tierName: tier.name, stars: me.stars };
    }
    return null;
  }, [currentPlayer, tiers, localGroupedPlayers]);

  const tierNames = tiers.map((t) => t.name);
  const rawTier = searchParams.get("tier");
  const activeTierName = tierNames.includes(rawTier ?? "")
    ? (rawTier as string)
    : (tierNames[0] ?? "");
  const activeTier = tiers.find((t) => t.name === activeTierName) ?? null;
  const allActivePlayers = activeTier ? (localGroupedPlayers[activeTier.id] ?? []) : [];

  // The cushion only has consequences where there's a tier to fall to — a 0★ loss in the
  // lowest tier (tiers arrive ordered by rank ascending) just floors, so hide it there.
  const showCushion = activeTier != null && activeTier.rank > (tiers[0]?.rank ?? 1);

  // Cross-tier, chronological (earliest→latest) list for the top-of-page horizontal strip.
  // Scheduled matches sort by their actual date/time; undated "assigned" matches (still
  // needing to be scheduled) have no date to sort by, so they're appended at the end —
  // oldest assignment first — putting the most actionable matches rightmost.
  const allPendingMatches = useMemo(() => {
    const flat: Array<{ match: LadderPendingMatch; tierName: string }> = [];
    for (const tier of tiers) {
      for (const match of pendingMatchesByTier[tier.id] ?? []) {
        flat.push({ match, tierName: tier.name });
      }
    }

    const scheduled = flat
      .filter((entry) => entry.match.status === "scheduled")
      .sort((a, b) => {
        const aKey = `${a.match.dateLocal ?? ""}T${a.match.timeLocal ?? ""}`;
        const bKey = `${b.match.dateLocal ?? ""}T${b.match.timeLocal ?? ""}`;
        return aKey.localeCompare(bKey);
      });

    const assigned = flat
      .filter((entry) => entry.match.status === "assigned")
      .sort((a, b) => a.match.matchId - b.match.matchId);

    return [...scheduled, ...assigned];
  }, [tiers, pendingMatchesByTier]);

  const matchStripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = matchStripRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [allPendingMatches.length]);

  const [isMatchStripOverflowing, setIsMatchStripOverflowing] = useState(false);
  useEffect(() => {
    const el = matchStripRef.current;
    if (!el) return;
    const checkOverflow = () =>
      setIsMatchStripOverflowing(el.scrollWidth > el.clientWidth + 1);
    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    return () => observer.disconnect();
  }, [allPendingMatches.length]);

  // ?mode=duo switches to the Duo Ladder. Ignored (solo) until the duo ladder is enabled.
  type LadderMode = "solo" | "duo";
  const mode: LadderMode = searchParams.get("mode") === "duo" && duo.available ? "duo" : "solo";
  const selectMode = (next: LadderMode) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "solo") params.delete("mode");
    else params.set("mode", next);
    params.delete("filter"); // the solo filters don't apply to duos
    router.push(`/ladder?${params.toString()}`);
  };

  type LadderPanel = "standings" | "results";
  const rawView = searchParams.get("view");
  const view: LadderPanel = rawView === "results" ? "results" : "standings";

  const selectView = (next: LadderPanel) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "standings") params.delete("view");
    else params.set("view", next);
    router.push(`/ladder?${params.toString()}`);
  };

  // fetchActiveCycle falls back to the latest cycle whatever its status, so a closed cycle still
  // renders here — label it final rather than implying the climb is still live.
  const isCycleClosed = activeCycleStatus === "completed";

  type LadderFilter = "optedIn" | "played" | "either" | "all";
  const rawFilter = searchParams.get("filter");
  // With the roulette hidden there's no opt-in to filter on: default to everyone placed, and fall
  // old optedIn/either links back to that.
  const defaultFilter: LadderFilter = LADDER_ROULETTE_ENABLED ? "either" : "all";
  const filter: LadderFilter = LADDER_ROULETTE_ENABLED
    ? rawFilter === "optedIn" || rawFilter === "played" || rawFilter === "all"
      ? rawFilter
      : "either"
    : rawFilter === "played"
      ? "played"
      : "all";

  const activePlayers = allActivePlayers.filter((p) => {
    if (filter === "all") return true;
    if (filter === "optedIn") return p.isOptedIn;
    if (filter === "played") return p.hasPlayedThisCycle;
    return p.isOptedIn || p.hasPlayedThisCycle;
  });

  const selectTier = (name: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tier", name);
    router.push(`/ladder?${params.toString()}`);
  };

  const setFilter = (next: LadderFilter) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === defaultFilter) params.delete("filter");
    else params.set("filter", next);
    router.push(`/ladder?${params.toString()}`);
  };

  async function toggleOptIn() {
    if (!currentPlayer) return;
    const next = !optIn;
    setOptIn(next); // optimistic
    setSavingOptIn(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");
      const res = await fetch("/api/players/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ is_ladder_opt_in: next }),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);

      const meId = String(currentPlayer.player_id);
      setLocalGroupedPlayers((prev) => {
        const updated: Record<number, LadderPlayer[]> = {};
        for (const [tierId, players] of Object.entries(prev)) {
          updated[Number(tierId)] = players.map((p) =>
            p.player_id === meId ? { ...p, isOptedIn: next } : p,
          );
        }
        return updated;
      });
    } catch (err) {
      console.error("[ladder] opt-in save error:", err);
      setOptIn(!next); // revert
    } finally {
      setSavingOptIn(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader activePath="/ladder" />

      <main className="pt-24 pb-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 mb-8 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl font-black tracking-tight text-white">
              {mode === "duo" ? "Duo Ladder" : "Tier Ladder"}
            </h1>
            <p className="mt-2 text-[#687FA3]">
              {mode === "duo"
                ? view === "results"
                  ? "Final duo tiers and stars from every cycle that has finished. Badges need at least 3 duo matches."
                  : "Fixed pairs climbing together. A duo is placed by the average of its two ratings; duo matches only move the duo's stars."
                : view === "results"
                ? "Final tiers and stars from every cycle that has finished. Badges need at least 3 ladder matches."
                : isCycleClosed
                  ? "This cycle has finished — these are its final standings, grouped by tier."
                  : LADDER_ROULETTE_ENABLED
                    ? "Standings for the current cycle, grouped by tier. Anyone can play ladder matches; the roulette draw is opt-in."
                    : "Standings for the current cycle, grouped by tier."}
            </p>
          </div>
          {activeCycle && (
            <span className="shrink-0 text-[10px] text-[#687FA3]/50 whitespace-nowrap pt-1">
              {activeCycle.label} · #{activeCycle.id}
              {isCycleClosed ? " · Completed" : ""}
            </span>
          )}
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 mb-6 flex flex-wrap items-center gap-2">
          {duo.available && (
            <div className="inline-flex items-center gap-1 rounded-full border border-[#00C8DC]/25 bg-[#00C8DC]/5 p-1">
              {(["solo", "duo"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectMode(m)}
                  aria-pressed={mode === m}
                  className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50 ${
                    mode === m ? "bg-[#1a2540] text-white" : "text-[#687FA3] hover:text-white"
                  }`}
                >
                  {m === "solo" ? "Solo" : "Duo"}
                </button>
              ))}
            </div>
          )}
          <div className="inline-flex items-center gap-1 rounded-full border border-[#687FA3]/20 bg-[#687FA3]/5 p-1">
            <button
              type="button"
              onClick={() => selectView("standings")}
              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${
                view === "standings"
                  ? "bg-[#1a2540] text-white"
                  : "text-[#687FA3] hover:text-white"
              }`}
            >
              Standings
            </button>
            <button
              type="button"
              onClick={() => selectView("results")}
              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${
                view === "results"
                  ? "bg-[#1a2540] text-white"
                  : "text-[#687FA3] hover:text-white"
              }`}
            >
              Results
            </button>
          </div>
        </div>

        {mode === "duo" ? (
          <LadderDuoView
            duo={duo}
            view={view}
            completedCycles={completedCycles}
            isLinked={isLinked}
            hasActiveCycle={hasActiveCycle}
            isCycleClosed={isCycleClosed}
          />
        ) : view === "results" ? (
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <LadderResultsPanel
              completedCycles={completedCycles}
              resultsByCycle={resultsByCycle}
            />
          </div>
        ) : (
          <>
        {LADDER_ROULETTE_ENABLED && (
          <LadderOptInBanner
            isLinked={isLinked}
            optIn={optIn}
            saving={savingOptIn}
            onToggle={toggleOptIn}
            tierName={myStanding?.tierName ?? null}
            stars={myStanding?.stars ?? null}
          />
        )}

        {/* Not gated on isLinked: the panel checks the session itself so its fetch starts sooner. */}
        {hasActiveCycle && !isCycleClosed && (
          <LadderQueuePanel
            // The roulette banner used to carry the player's own badge; with it hidden, the queue
            // panel does.
            tierName={LADDER_ROULETTE_ENABLED ? null : (myStanding?.tierName ?? null)}
            stars={myStanding?.stars ?? null}
          />
        )}

        {!hasActiveCycle ? (
          <p className="max-w-4xl mx-auto px-4 sm:px-6 text-sm text-[#687FA3]">
            The ladder hasn&apos;t started yet.
          </p>
        ) : tiers.length === 0 ? (
          <p className="max-w-4xl mx-auto px-4 sm:px-6 text-sm text-[#687FA3]">
            No tiers have been set up yet.
          </p>
        ) : (
          <>
            {allPendingMatches.length > 0 && (
              <div className="mb-6">
                <h2 className="max-w-4xl mx-auto px-4 sm:px-6 mb-2 text-[10px] font-black uppercase tracking-widest text-[#687FA3]/60">
                  Ladder Matches
                </h2>
                <div
                  ref={matchStripRef}
                  className={`flex gap-3 overflow-x-auto pb-2 px-4 sm:px-6 ${
                    isMatchStripOverflowing ? "" : "justify-center"
                  }`}
                  style={{ scrollbarWidth: "none" }}
                >
                  {allPendingMatches.map(({ match, tierName }) => (
                    <LadderMatchScrollCard
                      key={match.matchId}
                      match={match}
                      tierName={tierName}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2 mb-6">
              <div className="flex items-center gap-1 rounded-full border border-[#687FA3]/20 bg-[#687FA3]/5 p-1">
                {!LADDER_ROULETTE_ENABLED && (
                  <button
                    type="button"
                    onClick={() => setFilter("all")}
                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${
                      filter === "all"
                        ? "bg-[#1a2540] text-white"
                        : "text-[#687FA3] hover:text-white"
                    }`}
                  >
                    All
                  </button>
                )}
                {LADDER_ROULETTE_ENABLED && (
                  <button
                    type="button"
                    onClick={() => setFilter("optedIn")}
                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${
                      filter === "optedIn"
                        ? "bg-[#1a2540] text-white"
                        : "text-[#687FA3] hover:text-white"
                    }`}
                  >
                    In Roulette
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilter("played")}
                  className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${
                    filter === "played"
                      ? "bg-[#1a2540] text-white"
                      : "text-[#687FA3] hover:text-white"
                  }`}
                >
                  Played Only
                </button>
                {LADDER_ROULETTE_ENABLED && (
                  <button
                    type="button"
                    onClick={() => setFilter("either")}
                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${
                      filter === "either"
                        ? "bg-[#1a2540] text-white"
                        : "text-[#687FA3] hover:text-white"
                    }`}
                  >
                    Either
                  </button>
                )}
              </div>

              {filter !== "all" && (
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="px-2 py-1 text-[10px] font-black uppercase tracking-widest text-[#687FA3]/60 hover:text-white transition-colors cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>

            <div
              className="flex gap-2 overflow-x-auto pb-1 mb-6"
              style={{ scrollbarWidth: "none" }}
            >
              {tiers.map((tier) => {
                const isActive = tier.name === activeTierName;
                const count = (localGroupedPlayers[tier.id] ?? []).length;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => selectTier(tier.name)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#1a2540] text-white"
                        : "text-[#687FA3] hover:text-white"
                    }`}
                  >
                    <img
                      src={tierIconSrc(tier.name)}
                      alt=""
                      className="w-5 h-5 object-contain shrink-0"
                    />
                    {tier.name}
                    <span className="text-[10px] font-normal text-[#687FA3]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* The row dot's only explanation used to be a `title`, which never fires on touch. */}
            {LADDER_ROULETTE_ENABLED && (
              <p className="flex items-center gap-1.5 mb-2 text-[10px] text-[#687FA3]/60">
                <OptedInDot />= in the roulette draw
              </p>
            )}

            {activePlayers.length === 0 ? (
              <p className="text-sm text-[#687FA3]">
                {allActivePlayers.length === 0
                  ? "No players in this tier yet."
                  : "No one matches this filter yet — tap “Clear filters” to see the full tier."}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {activePlayers.map((player) => (
                  <div
                    key={player.player_id}
                    className="flex flex-col gap-1 rounded-lg border border-[#162032] bg-[#0f1729] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <PlayerCard
                        player={player}
                        size="sm"
                        showLatestRating={false}
                        openInNewTab
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        {LADDER_ROULETTE_ENABLED && player.isOptedIn && <OptedInDot />}
                        <span className="text-[10px] font-semibold text-[#687FA3]/60 tabular-nums">
                          {player.winsThisCycle}W
                        </span>
                        {showCushion && player.cushionAvailable !== null && (
                          <CushionBadge
                            cushionAvailable={player.cushionAvailable}
                            atRisk={player.stars === 0 && !player.cushionAvailable}
                          />
                        )}
                        <StarBadge stars={player.stars} />
                      </div>
                    </div>
                    <p className="pl-1 text-[10px] text-[#687FA3]/60">
                      {describeLadderEvent(player.lastEvent, tiers)}
                    </p>
                  </div>
                ))}
              </div>
            )}
            </div>
          </>
        )}
          </>
        )}
      </main>
    </div>
  );
}

export default function LadderView(props: LadderViewProps) {
  // Server data is masked (nicknames); members get real names/photos here.
  const { directory } = usePlayerDirectory();
  const withIdentity = useMemo(
    () => overlayPlayerIdentitiesDeep(props, directory),
    [props, directory],
  );
  return (
    <Suspense fallback={null}>
      <LadderViewContent {...withIdentity} />
    </Suspense>
  );
}
