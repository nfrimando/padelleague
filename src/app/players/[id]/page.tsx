"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import ProgressionSection from "@/components/player/ProgressionSection";
import RivalriesSection from "@/components/player/RivalriesSection";
import { useDashboardStats } from "@/lib/useDashboardStats";
import { usePlayerProfile } from "@/lib/usePlayerProfile";
import ProfileHero from "./ProfileHero";
import PartnersCard from "./PartnersCard";
import MatchHistory from "./MatchHistory";

const TOP_PARTNERS = 5;
const SECTION = "mb-4 sm:mb-6 sm:mx-6";

function ProfileSkeleton() {
  return (
    <div className="max-w-3xl mx-auto py-6 md:py-10">
      <div className="h-3 w-20 rounded bg-[#1a2540] animate-pulse mb-4 mx-4 sm:mx-6" />
      <div className={`${SECTION} h-52 bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl animate-pulse`} />
      <div className={`${SECTION} h-72 bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl animate-pulse`} />
    </div>
  );
}

function PlayerProfilePageContent() {
  const routeParams = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const playerId = String(routeParams?.id || "");

  const { player, matches, ratingEvents, latestRating, loading, notFound } =
    usePlayerProfile(playerId || null);

  // Wins, partners, rivals and the full rating chart, derived the same way as
  // the dashboard.
  const stats = useDashboardStats(
    matches,
    playerId,
    latestRating,
    ratingEvents,
    Infinity,
  );

  const topPartners = useMemo(
    () =>
      [...stats.partnerStats]
        .sort((a, b) => b.matchesPlayed - a.matchesPlayed || b.winRate - a.winRate)
        .slice(0, TOP_PARTNERS),
    [stats.partnerStats],
  );

  // Links to other players keep the current filters (only the id changes).
  const hrefFor = (pid: string | number) => {
    const base = `/players/${encodeURIComponent(String(pid))}`;
    return searchParamsString ? `${base}?${searchParamsString}` : base;
  };

  if (notFound) {
    return (
      <div className="min-h-screen bg-[#0E1523]">
        <SiteHeader />
        <div className="flex flex-col items-center justify-center gap-4 px-4 py-24">
          <h1 className="text-xl font-black text-white">Player not found</h1>
          <p className="text-sm text-[#687FA3]">This player does not exist.</p>
          <Link href="/players" className="text-sm text-[#00C8DC] hover:underline">
            ← Back to players
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader />

      {!player ? (
        <ProfileSkeleton />
      ) : (
        <div className="max-w-3xl mx-auto py-6 md:py-10">
          <Link
            href="/players"
            className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3] hover:text-[#00C8DC] transition-colors mb-4 px-4 sm:px-6"
          >
            ← Players
          </Link>

          <div className={SECTION}>
            <ProfileHero
              player={player}
              rating={latestRating}
              matchCount={stats.totalMatches}
              wins={stats.wins}
              winRate={stats.winRate}
              loading={loading}
            />
          </div>

          <div className={SECTION}>
            <ProgressionSection
              chartData={stats.chartData}
              currentRating={latestRating}
              peakRating={stats.peakRating}
              ratingLast5Delta={stats.ratingLast5Delta}
              currentStreak={stats.currentStreak}
              playerId={playerId}
              loading={loading}
              showMatchCards={false}
            />
          </div>

          <div className={SECTION}>
            <PartnersCard
              partners={topPartners}
              loading={loading}
              hrefFor={hrefFor}
            />
          </div>

          <div className={SECTION}>
            <RivalriesSection
              opponentStats={stats.opponentStats}
              loading={loading}
            />
          </div>

          <MatchHistory playerId={playerId} matches={matches} loading={loading} />
        </div>
      )}
    </div>
  );
}

export default function PlayerProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0E1523] flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <PlayerProfilePageContent />
    </Suspense>
  );
}
