import Link from "next/link";
import { Flame, Users } from "lucide-react";
import type { Player } from "@/lib/types";
import type { PlayerCardStats } from "@/lib/usePlayerCards";
import type { PlayerSortKey } from "@/app/players/playerSort";
import { formatMatchDateRelative } from "@/lib/utils";

type PlayerDiscoveryCardProps = {
  /** Identity already applied (see src/lib/playerPrivacy.ts). */
  player: Player;
  href: string;
  stats: PlayerCardStats | null;
  loadingStats?: boolean;
  /** Display name of the most-played partner (identity applied), if any. */
  partnerName?: string | null;
  /** The stat the list is sorted by: it gets a cyan pill so the order reads off the cards. */
  highlight?: Exclude<PlayerSortKey, "active">;
};

const ACTIVE_DAYS = 30;

/**
 * Stable per-player shade for the initials circle, kept inside the brand's
 * navy→blue range (hue 200–230) so cards differ without leaving the palette.
 */
export function avatarShade(playerId: string | number): string {
  let h = 0;
  for (const ch of String(playerId)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = 200 + (h % 31);
  const light = 22 + (h % 7);
  return `hsl(${hue} 32% ${light}%)`;
}

// Header band encodes activity: a cyan glow for players active in the last
// 30 days, muted slate otherwise.
const BAND_ACTIVE =
  "linear-gradient(135deg, rgba(0,200,220,0.22), rgba(22,32,50,0) 70%)";
const BAND_IDLE =
  "linear-gradient(135deg, rgba(104,127,163,0.16), rgba(22,32,50,0) 70%)";

export function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?"
  );
}

function daysSince(date: string | null): number | null {
  if (!date) return null;
  const t = new Date(date.length <= 10 ? `${date}T00:00:00` : date).getTime();
  return Number.isNaN(t) ? null : Math.floor((Date.now() - t) / 86_400_000);
}

/** Lightweight inline sparkline (no tooltips) for use in grids. */
export function MiniSparkline({
  points,
  className = "absolute inset-x-0 bottom-0 h-10 w-full",
}: {
  points: number[];
  className?: string;
}) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * 100;
    const y = 28 - ((v - min) / range) * 24;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className={className}
      aria-hidden
    >
      <polygon
        points={`0,30 ${coords.join(" ")} 100,30`}
        className="fill-[#00C8DC]/10"
      />
      <polyline
        points={coords.join(" ")}
        fill="none"
        vectorEffect="non-scaling-stroke"
        className="stroke-[#00C8DC]/60"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FormDots({ form }: { form: string }) {
  // `form` is newest first; show oldest → newest so the latest sits on the right.
  const results = form.slice(0, 5).split("").reverse();
  const slots = [...Array(5 - results.length).fill(null), ...results];
  return (
    <div
      className="flex items-center gap-1"
      aria-label={`Last ${results.length} results: ${results.join(" ") || "none"}`}
    >
      {slots.map((r, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full ${
            r === "W"
              ? "bg-[#00C8DC] shadow-[0_0_6px_rgba(0,200,220,0.6)]"
              : r === "L"
                ? "bg-[#687FA3]/45"
                : "border border-[#687FA3]/30"
          }`}
        />
      ))}
    </div>
  );
}

/** Cyan pill around the stat the list is sorted by. */
const HIGHLIGHT =
  "rounded-md bg-[#00C8DC]/12 px-1.5 py-0.5 ring-1 ring-[#00C8DC]/35 text-[#00C8DC]";

export function formatDebut(date: string): string {
  const d = new Date(date.length <= 10 ? `${date}T00:00:00` : date);
  return Number.isNaN(d.getTime())
    ? date.slice(0, 4)
    : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function Skeleton({ className }: { className: string }) {
  return <span className={`inline-block rounded bg-[#1a2540] animate-pulse ${className}`} />;
}

export default function PlayerDiscoveryCard({
  player,
  href,
  stats,
  loadingStats = false,
  partnerName = null,
  highlight,
}: PlayerDiscoveryCardProps) {
  const name = player.name?.trim() || player.nickname?.trim() || "Player";
  const nickname = player.nickname?.trim() || null;
  const showNickname = !!nickname && nickname !== name;
  const photo =
    player.image_link && player.image_link !== "null" ? player.image_link : null;

  const played = (stats?.matchesCompleted ?? 0) > 0;
  const rating = stats?.latestRating ?? null;
  const delta = stats?.rating30dDelta ?? null;
  const winRate =
    stats && stats.wins + stats.losses > 0
      ? Math.round((stats.wins / (stats.wins + stats.losses)) * 100)
      : null;
  const streak = stats?.streak ?? 0;
  const lastDays = daysSince(stats?.lastMatchDate ?? null);
  const isActive = lastDays !== null && lastDays <= ACTIVE_DAYS;
  const sinceYear = stats?.firstMatchDate?.slice(0, 4) ?? null;
  // Sorted by streak, any streak shows; otherwise only notable ones (3+).
  const showStreak = Math.abs(streak) >= (highlight === "streak" ? 1 : 3);

  return (
    <Link
      href={href}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#687FA3]/15 bg-[#162032] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#00C8DC]/40 hover:shadow-[0_10px_30px_-12px_rgba(0,200,220,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/70"
    >
      {/* ── Header band: tint, sparkline, avatar, rating ── */}
      <div
        className="relative h-20 sm:h-24 px-3 pt-3"
        style={{ backgroundImage: isActive ? BAND_ACTIVE : BAND_IDLE }}
      >
        {!loadingStats && <MiniSparkline points={stats?.spark ?? []} />}

        <div className="relative flex items-start justify-between gap-2">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt={name}
              loading="lazy"
              className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-full object-cover ring-2 ring-[#0E1523]/80"
            />
          ) : (
            <div
              className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-full ring-2 ring-[#0E1523]/80 flex items-center justify-center"
              style={{ backgroundColor: avatarShade(player.player_id) }}
            >
              <span className="text-sm sm:text-base font-black text-white/80">
                {initialsOf(name)}
              </span>
            </div>
          )}

          <div className="text-right leading-none">
            {loadingStats ? (
              <Skeleton className="h-6 w-12" />
            ) : (
              <p
                className={`text-xl sm:text-2xl font-black tracking-tighter tabular-nums text-[#00C8DC] drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)] ${highlight === "rating" ? `inline-block ${HIGHLIGHT}` : ""}`}
              >
                {rating !== null ? rating.toFixed(2) : "—"}
              </p>
            )}
            {!loadingStats && delta !== null && (
              <p
                className={`mt-1 font-bold tabular-nums ${delta > 0 ? "text-emerald-400" : "text-rose-400"} ${
                  highlight === "hot"
                    ? `inline-block rounded-md px-1.5 py-0.5 text-[11px] ring-1 ${delta > 0 ? "bg-emerald-400/10 ring-emerald-400/35" : "bg-rose-400/10 ring-rose-400/30"}`
                    : "text-[10px]"
                }`}
                title="Rating change over the last 30 days"
              >
                {delta > 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(2)}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── Body: name, nickname, streak, form ── */}
      <div className="flex flex-1 flex-col gap-2 px-3 pt-2.5 pb-3">
        <div className="min-w-0">
          <p className="text-sm font-black italic uppercase tracking-tight leading-tight text-white line-clamp-2 group-hover:text-[#00C8DC] transition-colors">
            {name}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 min-h-[16px]">
            {showNickname && (
              <span className="truncate text-[11px] text-[#687FA3]">
                &ldquo;{nickname}&rdquo;
              </span>
            )}
            {!loadingStats && showStreak && (
              <span
                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-px text-[9px] font-black uppercase tracking-wider ${
                  streak > 0
                    ? "bg-orange-500/15 text-orange-300"
                    : "bg-[#687FA3]/15 text-[#687FA3]"
                } ${highlight === "streak" && streak > 0 ? "ring-1 ring-orange-400/50" : ""}`}
                title={streak > 0 ? `${streak} wins in a row` : `${-streak} losses in a row`}
              >
                {streak > 0 && <Flame size={10} />}
                {Math.abs(streak)}
                {streak > 0 ? "W" : "L"}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 min-h-[14px]">
          {loadingStats ? (
            <Skeleton className="h-2.5 w-20" />
          ) : played ? (
            <>
              <FormDots form={stats?.form ?? ""} />
              {winRate !== null && (
                <span
                  className={`text-[10px] font-bold tabular-nums ${highlight === "winrate" ? HIGHLIGHT : "text-white/70"}`}
                >
                  {winRate}% <span className="font-normal text-[#687FA3]">W</span>
                </span>
              )}
            </>
          ) : (
            <span className="text-[10px] text-[#687FA3]">No matches yet</span>
          )}
        </div>

        {/* ── Footer: partner, since, matches, activity ── */}
        <div className="mt-auto border-t border-[#687FA3]/10 pt-2 space-y-1 text-[10px] text-[#687FA3]">
          {loadingStats ? (
            <>
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="h-2.5 w-28" />
            </>
          ) : played ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1">
                  {partnerName && (
                    <>
                      <Users size={10} className="shrink-0" />
                      <span className="truncate text-white/70">{partnerName}</span>
                      <span className="shrink-0">×{stats?.topPartnerMatches}</span>
                    </>
                  )}
                </span>
                {highlight === "new" && stats?.firstMatchDate ? (
                  <span className={`shrink-0 font-bold ${HIGHLIGHT}`}>
                    Debut {formatDebut(stats.firstMatchDate)}
                  </span>
                ) : (
                  sinceYear && <span className="shrink-0">Since {sinceYear}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${isActive ? "bg-[#00C8DC] shadow-[0_0_6px_rgba(0,200,220,0.8)]" : "bg-[#687FA3]/40"}`}
                  title={isActive ? "Played in the last 30 days" : "Not active recently"}
                />
                <span className="truncate">
                  <span
                    className={`font-bold tabular-nums ${highlight === "matches" ? HIGHLIGHT : "text-white/70"}`}
                  >
                    {stats?.matchesCompleted}
                  </span>{" "}
                  matches
                  {stats?.lastMatchDate && (
                    <> · {formatMatchDateRelative(stats.lastMatchDate)}</>
                  )}
                </span>
              </div>
            </>
          ) : (
            <span>Waiting for a first match</span>
          )}
        </div>
      </div>
    </Link>
  );
}
