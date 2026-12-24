// app/page.tsx
"use client";

const WEBSITE_VERSION = "0.8.30";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import MatchCard from "@/components/MatchCard";
import HomeStats from "./HomeStats";
import SiteHeader from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";
import { PUBLIC_PLAYER_EMBED, applyTeamIdentities } from "@/lib/playerPrivacy";
import { loadPlayerDirectory } from "@/lib/usePlayerDirectory";
import { MatchWithTeams, MatchSet } from "@/lib/types";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import { useAuthUser } from "@/lib/useAuthUser";
import {
  assembleMatchesWithTeamsAndSets,
  groupByMatchId,
  type MatchRow,
  type MatchTeamRow,
} from "@/lib/matchAssembly";

// ─── Types ────────────────────────────────────────────────────────────────────

type LatestEvent = {
  event_id: number;
  name: string;
  status: "ongoing" | "completed";
} | null;

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function HomePage() {
  const [latestEvent, setLatestEvent] = useState<LatestEvent>(null);
  const [recentMatches, setRecentMatches] = useState<MatchWithTeams[]>([]);
  const [loading, setLoading] = useState(true);
  // Player lookup only gates private photos in HomeStats; the hero CTA uses the
  // fast local session check so it never waits on the network.
  const { isLinked } = useCurrentPlayer();
  const { user: authUser, isLoading: authLoading } = useAuthUser();

  // Fetch all homepage data
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setRecentMatches([]);

      // ── 1. Latest event (hero pill) ──────────────────────────────────────
      // League stats cards load themselves — see HomeStats.
      const [{ data: ongoingEventData }, { data: completedEventData }] = await Promise.all([
        supabase
          .from("events")
          .select("event_id,name,start_date")
          .eq("status", "ongoing")
          .eq("visibility", "published")
          .is("deleted_at", null)
          .order("start_date", { ascending: false })
          .limit(1),
        supabase
          .from("events")
          .select("event_id,name,start_date")
          .eq("status", "completed")
          .eq("visibility", "published")
          .is("deleted_at", null)
          .order("start_date", { ascending: false })
          .limit(1),
      ]);

      const event: LatestEvent = ongoingEventData?.[0]
        ? {
            event_id: ongoingEventData[0].event_id,
            name: ongoingEventData[0].name,
            status: "ongoing",
          }
        : completedEventData?.[0]
          ? {
              event_id: completedEventData[0].event_id,
              name: completedEventData[0].name,
              status: "completed",
            }
          : null;

      if (!cancelled) setLatestEvent(event);

      // ── 2. Recent completed matches ──────────────────────────────────────
      const { data: matchRows } = await supabase
        .from("matches")
        .select("*")
        .eq("status", "completed")
        .order("date_local", { ascending: false, nullsFirst: false })
        .order("match_id", { ascending: false })
        .limit(5);

      if (matchRows && matchRows.length > 0 && !cancelled) {
        const matchIds = matchRows.map((m) => m.match_id);

        const [{ data: teamsData }, { data: setsData }] = await Promise.all([
          supabase
            .from("match_teams")
            .select(
              `*, player_1:player_1_id(${PUBLIC_PLAYER_EMBED}), player_2:player_2_id(${PUBLIC_PLAYER_EMBED})`,
            )
            .in("match_id", matchIds),
          supabase
            .from("match_sets")
            .select("*")
            .in("match_id", matchIds)
            .order("set_number", { ascending: true }),
        ]);

        const assembled = assembleMatchesWithTeamsAndSets({
          matches: matchRows as MatchRow[],
          teamsByMatchId: groupByMatchId(
            applyTeamIdentities(
              (teamsData ?? []) as MatchTeamRow[],
              await loadPlayerDirectory(),
            ),
          ),
          setsByMatchId: groupByMatchId((setsData ?? []) as MatchSet[]),
          ratingLookup: new Map(),
        });

        if (!cancelled) setRecentMatches(assembled);
      }

      if (!cancelled) setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#0E1523] text-white font-sans selection:bg-[#00C8DC] selection:text-[#0E1523]">
      <div className="fixed w-full z-50">
        <SiteHeader activePath="/" />
      </div>

      {/* ── Hero + Stats (single flex-col section) ───────────────────────── */}
      {/* Stats live inside the hero as the last row so they can never
          overlap the hero content regardless of viewport height.          */}
      <section className="relative flex flex-col overflow-hidden">
        {/* Background — line-art outlines of league players (Season X champions).
            Generated from the poster: subject mask + edge detection, white lines
            on transparent. Faded on the left so the hero text stays readable. */}
        <div aria-hidden="true" className="absolute inset-0 z-0 pointer-events-none">
          <Image
            src="/images/home/players-lineart.png"
            alt=""
            width={1269}
            height={870}
            priority
            className="absolute top-20 left-1/2 -translate-x-1/2 w-[170%] max-w-none opacity-[0.16] sm:w-[120%] md:top-auto md:bottom-16 md:left-auto md:right-0 md:translate-x-0 md:w-[78%] md:opacity-[0.22] lg:w-[68%]"
          />
          <div className="absolute inset-0 hidden md:block bg-gradient-to-r from-[#0E1523] via-[#0E1523]/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E1523] via-transparent to-transparent" />
        </div>

        {/* Hero content — fills available height, centers text vertically */}
        <div className="relative z-20 flex items-center min-h-[75vh] w-full">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full pt-28">
            <div className="max-w-3xl space-y-4 md:space-y-6">
              <div className="inline-block bg-[#00C8DC]/10 text-[#00C8DC] px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase">
                {latestEvent
                  ? `${latestEvent.name} · ${
                      latestEvent.status === "ongoing"
                        ? "Now Live"
                        : "Recently Completed"
                    }`
                  : "Philippines' Premier Circuit"}
              </div>
              <h1 className="text-5xl sm:text-7xl md:text-[9rem] font-black italic leading-[0.85] tracking-tighter uppercase">
                Padel League <span className="text-[#00C8DC]">PH.</span>
              </h1>
              <p className="text-base md:text-xl text-[#687FA3] font-medium leading-relaxed max-w-xl">
                Track every match, climb the rankings, and follow the best padel
                players in the Philippines.
              </p>
              <div className="flex flex-wrap gap-3 md:gap-4 pt-2 md:pt-4 pb-12 md:pb-16">
                {/* Primary CTA — same cyan pill in every auth state so nothing
                    jumps. Both labels are stacked in one grid cell so the
                    pill is always sized to the longer one; the right label
                    fades in once the (local, near-instant) session check is done. */}
                {(() => {
                  const ctaClass =
                    "bg-[#00C8DC] text-[#0E1523] px-8 md:px-10 py-3 md:py-4 rounded-full font-black text-[11px] tracking-widest flex items-center gap-2";
                  const showDashboard = !authLoading && !!authUser;
                  const showJoin = !authLoading && !authUser;
                  const inner = (
                    <>
                      <span className="grid">
                        <span
                          className={`col-start-1 row-start-1 transition-opacity duration-200 ${showDashboard ? "opacity-100" : "opacity-0"}`}
                          aria-hidden={!showDashboard}
                        >
                          MY DASHBOARD
                        </span>
                        <span
                          className={`col-start-1 row-start-1 transition-opacity duration-200 ${showJoin ? "opacity-100" : "opacity-0"}`}
                          aria-hidden={!showJoin}
                        >
                          JOIN THE LEAGUE
                        </span>
                      </span>
                      <ChevronRight
                        className={`group-hover:translate-x-1 transition-[transform,opacity] duration-200 ${authLoading ? "opacity-0" : "opacity-100"}`}
                      />
                    </>
                  );
                  return authLoading ? (
                    <span aria-busy="true" className={ctaClass}>
                      {inner}
                    </span>
                  ) : (
                    <Link
                      href={authUser ? "/dashboard" : "/join"}
                      className={`${ctaClass} hover:bg-white transition-colors group`}
                    >
                      {inner}
                    </Link>
                  );
                })()}
                <Link
                  href="/matches"
                  className="bg-[#162032] border border-[#00C8DC]/40 text-[#00C8DC] px-8 md:px-10 py-3 md:py-4 rounded-full font-black text-[11px] tracking-widest hover:border-[#00C8DC] transition-all"
                >
                  VIEW MATCHES
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Stats — pinned below hero content, inside the same section */}
        <div className="relative z-20 px-4 sm:px-6 pb-10 md:pb-12">
          <HomeStats canSeePrivatePhotos={isLinked} />
        </div>
      </section>

      {/* ── Recent Matches ────────────────────────────────────────────────── */}
      <section className="pt-16 pb-20 md:pt-20 md:pb-24 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-4">
            <div>
              <div className="inline-block bg-[#00C8DC]/10 text-[#00C8DC] px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase mb-4">
                Latest Action
              </div>
              <h2 className="text-4xl md:text-5xl font-black italic uppercase tracking-tighter">
                Recent <span className="text-[#00C8DC]">Matches</span>
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div
                  key={i}
                  className="bg-[#162032]/50 border border-[#687FA3]/10 rounded-2xl h-24 animate-pulse"
                />
              ))}
            </div>
          ) : recentMatches.length === 0 ? (
            <p className="text-[#687FA3] text-sm font-medium">
              No completed matches yet.
            </p>
          ) : (
            <div className="space-y-3">
              {recentMatches.map((match) => (
                <MatchCard key={match.match_id} match={match} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="py-16 border-t border-[#162032]">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-3 opacity-50">
            <span className="font-black text-lg tracking-tighter uppercase italic">
              PADEL LEAGUE PH
            </span>
          </div>

          <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
            {(
              [
                ["/players", "Players"],
                ["/matches", "Matches"],
                ["/courts", "Courts"],
                ["/events", "Events"],
              ] as const
            ).map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-white transition-colors">
                {label}
              </Link>
            ))}
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 mt-8 flex flex-wrap justify-center md:justify-end gap-x-6 gap-y-2 text-[11px] text-[#687FA3]/70">
          {(
            [
              ["/about", "About"],
              ["/privacy", "Privacy Policy"],
              ["/terms", "Terms of Service"],
            ] as const
          ).map(([href, label]) => (
            <Link key={href} href={href} className="hover:text-white transition-colors">
              {label}
            </Link>
          ))}
        </div>
      </footer>

      <div className="fixed bottom-3 right-3 text-[11px] text-gray-500">
        {WEBSITE_VERSION}
      </div>
    </div>
  );
}
