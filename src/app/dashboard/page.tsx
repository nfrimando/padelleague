"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SignInPrompt from "@/components/SignInPrompt";
import ProfileLinkingPanel from "@/components/ProfileLinkingPanel";
import EditProfileModal from "@/components/EditProfileModal";
import ProgressionSection from "@/components/player/ProgressionSection";
import RivalriesSection from "@/components/player/RivalriesSection";
import CourtsPassport from "@/components/courts/CourtsPassport";
import PartnersCard from "@/app/players/[id]/PartnersCard";
import { supabase } from "@/lib/supabase";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import { usePlayerProfile } from "@/lib/usePlayerProfile";
import { useDashboardStats } from "@/lib/useDashboardStats";
import { usePlayerCards } from "@/lib/usePlayerCards";
import { useClubIndex } from "@/lib/courts/useClubIndex";
import { useNavHeight } from "@/lib/useNavHeight";
import type { Player } from "@/lib/types";
import DashboardHero from "./DashboardHero";
import DashboardTodo, { todoCount } from "./DashboardTodo";
import MyMatches from "./MyMatches";
import RecalibrationRequestModal from "./RecalibrationRequestModal";
import SectionNav, { type NavSection } from "./SectionNav";
import ShareCardSheet from "./ShareCardSheet";
import { useDashboardTodos } from "./useDashboardTodos";

const TOP_PARTNERS = 5;

function Spinner() {
  return (
    <div className="flex items-center justify-center py-32">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#00C8DC] border-t-transparent" />
    </div>
  );
}

function Section({ id, title, offset, children }: { id: string; title?: string; offset: number; children: ReactNode }) {
  return (
    <section id={id} aria-label={title ?? id} style={{ scrollMarginTop: offset }} className="space-y-3">
      {title && (
        <h2 className="px-4 sm:px-0 text-[11px] font-black uppercase tracking-[0.3em] text-white/80">{title}</h2>
      )}
      {children}
    </section>
  );
}

/** The signed-in member's dashboard, for a linked player. */
function MemberDashboard({ player, onPlayerSaved }: { player: Player; onPlayerSaved: (p: Player) => void }) {
  const playerId = String(player.player_id);
  const { matches, ratingEvents, latestRating, loading } = usePlayerProfile(playerId);
  const stats = useDashboardStats(matches, playerId, latestRating, ratingEvents, Infinity);
  const { cards } = usePlayerCards();
  const card = cards.get(playerId);
  const todos = useDashboardTodos(playerId);
  const clubs = useClubIndex();
  const offset = useNavHeight() + 60;

  const [shareOpen, setShareOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [reassessOpen, setReassessOpen] = useState(false);

  const topPartners = useMemo(
    () =>
      [...stats.partnerStats]
        .sort((a, b) => b.matchesPlayed - a.matchesPlayed || b.winRate - a.winRate)
        .slice(0, TOP_PARTNERS),
    [stats.partnerStats],
  );

  const todoItems = todoCount(todos);
  const sections: NavSection[] = [
    { id: "you", label: "You" },
    ...(todoItems > 0 ? [{ id: "todo", label: "To do", count: todoItems }] : []),
    { id: "people", label: "People" },
    { id: "courts", label: "Courts" },
    { id: "matches", label: "Matches" },
    { id: "rating", label: "Rating" },
  ];

  const hasPeople = loading || stats.partnerStats.length > 0 || stats.opponentStats.length > 0;

  return (
    <>
      <SectionNav sections={sections} />

      <div className="mt-4 space-y-8">
        <Section id="you" offset={offset}>
          <DashboardHero
            player={player}
            rating={latestRating}
            stats={stats}
            card={card}
            loading={loading}
            onShare={() => setShareOpen(true)}
            onEditProfile={() => setEditOpen(true)}
            onRequestReassessment={() => setReassessOpen(true)}
          />
        </Section>

        {todoItems > 0 && (
          <Section id="todo" title="To do" offset={offset}>
            <DashboardTodo todos={todos} verified={!!player.is_profile_complete} />
          </Section>
        )}

        <Section id="people" title="People" offset={offset}>
          {hasPeople ? (
            <div className="space-y-4">
              <PartnersCard partners={topPartners} loading={loading} hrefFor={(id) => `/players/${encodeURIComponent(String(id))}`} />
              <RivalriesSection opponentStats={stats.opponentStats} loading={loading} />
            </div>
          ) : (
            <p className="px-4 sm:px-0 text-sm text-[#687FA3]">Your partners and rivals show up after your first match.</p>
          )}
        </Section>

        <Section id="courts" title="Courts" offset={offset}>
          <div className="px-4 sm:px-0">
            {clubs.loading ? (
              <div className="h-24 rounded-2xl bg-[#162032] animate-pulse" />
            ) : (
              <CourtsPassport
                names={clubs.names}
                clubOf={clubs.clubOf}
                leagueClubs={clubs.leagueClubs}
                empty={
                  <p className="text-sm text-[#687FA3]">
                    No league matches at a mapped club yet.{" "}
                    <Link href="/courts" className="text-[#00C8DC] hover:underline">
                      Explore the courts
                    </Link>
                  </p>
                }
              />
            )}
          </div>
        </Section>

        <Section id="matches" title="Matches" offset={offset}>
          <MyMatches playerId={playerId} matches={matches} loading={loading} />
        </Section>

        <Section id="rating" title="Rating" offset={offset}>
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
        </Section>

        <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#687FA3]/10 px-4 pt-5 sm:px-0 text-[11px] font-black uppercase tracking-widest text-[#687FA3]">
          <span className="text-[#687FA3]/60">More</span>
          <Link href="/predict" className="hover:text-[#00C8DC] transition-colors">Predict</Link>
          <Link href="/tools/duel" className="hover:text-[#00C8DC] transition-colors">Duel roulette</Link>
          <Link href="/tools/find" className="hover:text-[#00C8DC] transition-colors">Find a game</Link>
        </footer>
      </div>

      <ShareCardSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        playerId={playerId}
        nickname={player.nickname ?? null}
        version={`${stats.totalMatches}-${latestRating?.toFixed(2) ?? "x"}`}
      />
      <EditProfileModal
        player={player}
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setEditOpen(false);
          onPlayerSaved(updated);
        }}
      />
      <RecalibrationRequestModal isOpen={reassessOpen} onClose={() => setReassessOpen(false)} />
    </>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, player: currentPlayer, isLoading } = useCurrentPlayer();
  // Edits and a fresh profile link replace the fetched row without a refetch.
  const [override, setOverride] = useState<Player | null>(null);
  const player = override ?? currentPlayer;

  async function signOut() {
    try {
      await supabase.auth.signOut();
    } finally {
      router.replace("/");
    }
  }

  if (!isLoading && !user) {
    return <SignInPrompt redirectTo="/dashboard" title="Dashboard" message="Sign in to access your dashboard." />;
  }

  return (
    <div className="min-h-screen bg-[#0E1523] text-white font-sans">
      <SiteHeader
        activePath="/dashboard"
        rightSlot={
          user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#687FA3] hover:text-white transition-colors"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : null
        }
      />

      <main className="mx-auto max-w-3xl pb-16 pt-4 sm:px-6 md:pt-8">
        {isLoading && !player ? (
          <Spinner />
        ) : !player && user ? (
          <ProfileLinkingPanel user={user} onProfileLinked={setOverride} />
        ) : player ? (
          <MemberDashboard player={player} onPlayerSaved={setOverride} />
        ) : null}
      </main>
    </div>
  );
}
