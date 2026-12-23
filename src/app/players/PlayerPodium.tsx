import Link from "next/link";
import { Crown, Flame, Medal } from "lucide-react";
import type { Player } from "@/lib/types";
import type { PlayerCardStats } from "@/lib/usePlayerCards";
import {
  FormDots,
  MiniSparkline,
  avatarShade,
  formatDebut,
  initialsOf,
} from "@/components/PlayerDiscoveryCard";
import type { PlayerSortKey } from "./playerSort";

type PodiumSort = Exclude<PlayerSortKey, "active">;

// Same gold / silver / bronze as the ladder podium (LadderResultsPanel).
const MEDALS = [
  {
    label: "1st",
    color: "#FACC15",
    glow: "rgba(250,204,21,0.28)",
    Icon: Crown,
  },
  {
    label: "2nd",
    color: "#CBD5E1",
    glow: "rgba(203,213,225,0.20)",
    Icon: Medal,
  },
  { label: "3rd", color: "#D97706", glow: "rgba(217,119,6,0.24)", Icon: Medal },
] as const;

function signed(n: number): string {
  return `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(2)}`;
}

function winPct(s: PlayerCardStats): number | null {
  const decided = s.wins + s.losses;
  return decided > 0 ? Math.round((s.wins / decided) * 100) : null;
}

/** The big number on the podium card: the stat the list is sorted by. */
function featured(
  sort: PodiumSort,
  s: PlayerCardStats,
): { value: string; label: string } {
  switch (sort) {
    case "rating":
      return { value: s.latestRating?.toFixed(2) ?? "—", label: "Rating" };
    case "hot":
      return {
        value: s.rating30dDelta != null ? signed(s.rating30dDelta) : "—",
        label: "Last 30 days",
      };
    case "winrate":
      return {
        value: `${winPct(s) ?? "—"}%`,
        label: `Win rate · ${s.wins}–${s.losses}`,
      };
    case "matches":
      return { value: String(s.matchesCompleted), label: "Matches played" };
    case "streak":
      return {
        value: `${Math.abs(s.streak)}${s.streak >= 0 ? "W" : "L"}`,
        label: s.streak >= 0 ? "Win streak" : "Losing streak",
      };
    case "new":
      return {
        value: s.firstMatchDate ? formatDebut(s.firstMatchDate) : "—",
        label: "Debut",
      };
  }
}

/** Three small stats under the big one, leaving out whichever is featured. */
function sideStats(
  sort: PodiumSort,
  s: PlayerCardStats,
): Array<{ value: string; label: string }> {
  const all: Array<{ key: PodiumSort; value: string; label: string }> = [
    {
      key: "rating",
      value: s.latestRating?.toFixed(2) ?? "—",
      label: "Rating",
    },
    {
      key: "winrate",
      value: winPct(s) != null ? `${winPct(s)}%` : "—",
      label: "Win",
    },
    { key: "matches", value: String(s.matchesCompleted), label: "Played" },
    {
      key: "hot",
      value: s.rating30dDelta != null ? signed(s.rating30dDelta) : "—",
      label: "30d",
    },
  ];
  return all.filter((x) => x.key !== sort).slice(0, 3);
}

function PodiumCard({
  player,
  stats,
  rank,
  sort,
}: {
  player: Player;
  stats: PlayerCardStats;
  rank: 0 | 1 | 2;
  sort: PodiumSort;
}) {
  const medal = MEDALS[rank];
  const first = rank === 0;
  const name = player.name?.trim() || player.nickname?.trim() || "Player";
  const nickname = player.nickname?.trim() || null;
  const photo =
    player.image_link && player.image_link !== "null"
      ? player.image_link
      : null;
  const big = featured(sort, stats);
  const hotStreak = stats.streak >= 3;

  return (
    <Link
      href={`/players/${encodeURIComponent(String(player.player_id))}`}
      className={`group relative isolate flex flex-col items-center overflow-hidden rounded-3xl border bg-[#131c2e] px-3 text-center transition-all duration-300 hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/70 ${
        first ? "pt-6 pb-5 sm:pt-9 sm:pb-7" : "pt-5 pb-4 sm:pt-6 sm:pb-5"
      }`}
      style={{
        borderColor: `${medal.color}55`,
        boxShadow: `0 18px 40px -18px ${medal.glow}, inset 0 1px 0 ${medal.color}22`,
      }}
    >
      {/* Medal-coloured spotlight from the top */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          backgroundImage: `radial-gradient(120% 70% at 50% 0%, ${medal.glow}, transparent 65%)`,
        }}
      />
      {/* Giant rank numeral */}
      <span
        className="pointer-events-none absolute -right-1 -top-4 -z-10 select-none text-[110px] font-black italic leading-none tracking-tighter sm:text-[140px]"
        style={{ color: `${medal.color}14` }}
        aria-hidden
      >
        {rank + 1}
      </span>
      {/* Rating history across the bottom */}
      <MiniSparkline
        points={stats.spark}
        className="absolute inset-x-0 bottom-0 -z-10 h-16 w-full opacity-60 sm:h-20"
      />
      {/* Sheen that sweeps across on hover */}
      <div className="pointer-events-none absolute inset-0 -z-10 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent motion-safe:transition-transform motion-safe:duration-1000 group-hover:translate-x-full" />

      {/* Place */}
      <span
        className="mb-3 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em]"
        style={{
          color: medal.color,
          borderColor: `${medal.color}55`,
          backgroundColor: `${medal.color}12`,
        }}
      >
        <medal.Icon size={11} />
        {medal.label}
      </span>

      {/* Avatar with a medal ring */}
      <div className="relative">
        <div
          className={`rounded-full p-[3px] ${first ? "motion-safe:animate-pulse-ring" : ""}`}
          style={{
            background: `conic-gradient(from 210deg, ${medal.color}, ${medal.color}33, ${medal.color})`,
            boxShadow: `0 0 24px ${medal.glow}`,
          }}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt={name}
              className={`${first ? "h-20 w-20 sm:h-24 sm:w-24" : "h-14 w-14 sm:h-20 sm:w-20"} rounded-full object-cover ring-2 ring-[#0E1523]`}
            />
          ) : (
            <div
              className={`${first ? "h-20 w-20 sm:h-24 sm:w-24" : "h-14 w-14 sm:h-20 sm:w-20"} flex items-center justify-center rounded-full ring-2 ring-[#0E1523]`}
              style={{ backgroundColor: avatarShade(player.player_id) }}
            >
              <span
                className={`${first ? "text-2xl" : "text-lg sm:text-xl"} font-black text-white/80`}
              >
                {initialsOf(name)}
              </span>
            </div>
          )}
        </div>
        {hotStreak && (
          <span
            className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-white ring-2 ring-[#131c2e]"
            title={`${stats.streak} wins in a row`}
          >
            <Flame size={12} />
          </span>
        )}
      </div>

      {/* Name */}
      <p
        className={`mt-3 w-full truncate font-black italic uppercase tracking-tight text-white transition-colors group-hover:text-[#00C8DC] ${first ? "text-lg sm:text-xl" : "text-sm sm:text-base"}`}
      >
        {name}
      </p>
      <p className="h-4 w-full truncate text-[11px] text-[#687FA3]">
        {nickname && nickname !== name ? `“${nickname}”` : ""}
      </p>

      {/* The sorted stat, big */}
      <p
        className={`mt-2 font-black tracking-tighter tabular-nums leading-none ${first ? "text-4xl sm:text-5xl" : "text-2xl sm:text-4xl"}`}
        style={{
          backgroundImage: `linear-gradient(180deg, #ffffff, ${medal.color})`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      >
        {big.value}
      </p>
      <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#687FA3]">
        {big.label}
      </p>

      {/* Side stats */}
      <div className="mt-3 grid w-full max-w-[260px] grid-cols-3 divide-x divide-[#687FA3]/15 rounded-xl border border-[#687FA3]/15 bg-[#0E1523]/60 py-1.5 backdrop-blur-sm">
        {sideStats(sort, stats).map((s) => (
          <div key={s.label} className="min-w-0 px-1">
            <p className="truncate text-xs font-bold tabular-nums text-white/85">
              {s.value}
            </p>
            <p className="text-[9px] uppercase tracking-wider text-[#687FA3]">
              {s.label}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-3">
        <FormDots form={stats.form} />
      </div>
    </Link>
  );
}

/**
 * The top three of a sort as a podium: 1st in the middle and raised on
 * desktop, full width on top with 2nd and 3rd side by side on mobile.
 */
export default function PlayerPodium({
  entries,
  sort,
}: {
  entries: Array<{ player: Player; stats: PlayerCardStats }>;
  sort: PodiumSort;
}) {
  // Desktop order is 2 · 1 · 3; mobile is 1 on top, then 2 and 3.
  const placement = [
    "col-span-2 sm:col-span-1 sm:order-2",
    "sm:order-1 sm:mt-10",
    "sm:order-3 sm:mt-14",
  ];
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:items-start">
      {entries.slice(0, 3).map(({ player, stats }, i) => (
        <div
          key={String(player.player_id)}
          className={`grid motion-safe:animate-card-in ${placement[i]}`}
          style={{ animationDelay: `${[80, 0, 160][i]}ms` }}
        >
          <PodiumCard
            player={player}
            stats={stats}
            rank={i as 0 | 1 | 2}
            sort={sort}
          />
        </div>
      ))}
    </div>
  );
}
