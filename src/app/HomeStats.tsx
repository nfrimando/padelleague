"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { PUBLIC_PLAYER_COLUMNS, applyPlayerIdentity } from "@/lib/playerPrivacy";
import { loadPlayerDirectory } from "@/lib/usePlayerDirectory";

// ─── Types ────────────────────────────────────────────────────────────────────

type AvatarPlayer = {
  player_id: number | string;
  name: string | null;
  nickname: string | null;
  image_link: string | null;
  is_public: boolean | null;
};

type MonthBucket = { key: string; label: string; count: number };

type HomeStatsData = {
  players: number;
  debutedThisYear: number;
  recentPlayers: AvatarPlayer[];
  matches: number;
  matchesByMonth: MonthBucket[];
  sets: number;
  games: number;
  bagels: number;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) => n.toLocaleString("en-US");

const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Last 12 months (oldest → newest), each with a YYYY-MM key. */
function lastTwelveMonths(now: Date): MonthBucket[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return {
      key: monthKey(d),
      label: d.toLocaleString("en-US", { month: "short", year: "numeric" }),
      count: 0,
    };
  });
}

const SET_PAGE_SIZE = 1000;

/** Sum all games across match_sets, paging past the API's 1000-row cap. */
async function fetchTotalGames(): Promise<number> {
  let total = 0;
  for (let from = 0; ; from += SET_PAGE_SIZE) {
    const { data } = await supabase
      .from("match_sets")
      .select("team_1_games,team_2_games")
      .order("match_id", { ascending: true })
      .order("set_number", { ascending: true })
      .range(from, from + SET_PAGE_SIZE - 1);
    const rows = data ?? [];
    for (const r of rows) {
      total += (r?.team_1_games ?? 0) + (r?.team_2_games ?? 0);
    }
    if (rows.length < SET_PAGE_SIZE) break;
  }
  return total;
}

const MATCH_PAGE_SIZE = 1000;

/**
 * Each player's debut = date of their first completed match. (players.created_at
 * reflects the 2026 data import, not when people actually joined the league.)
 */
async function fetchPlayerDebuts(): Promise<Map<string, string>> {
  const debuts = new Map<string, string>();
  for (let from = 0; ; from += MATCH_PAGE_SIZE) {
    const { data } = await supabase
      .from("matches")
      .select("match_id,date_local,match_teams(player_1_id,player_2_id)")
      .eq("status", "completed")
      .not("date_local", "is", null)
      .order("match_id", { ascending: true })
      .range(from, from + MATCH_PAGE_SIZE - 1);
    const rows = (data ?? []) as {
      date_local: string | null;
      match_teams: { player_1_id: number | null; player_2_id: number | null }[] | null;
    }[];
    for (const m of rows) {
      const date = m?.date_local;
      if (!date) continue;
      for (const t of m?.match_teams ?? []) {
        for (const id of [t?.player_1_id, t?.player_2_id]) {
          if (id == null) continue;
          const key = String(id);
          const prev = debuts.get(key);
          if (!prev || date < prev) debuts.set(key, date);
        }
      }
    }
    if (rows.length < MATCH_PAGE_SIZE) break;
  }
  return debuts;
}

/** The 5 most recently debuted players (photo visibility is decided at render time). */
async function fetchRecentDebutAvatars(debuts: Map<string, string>): Promise<AvatarPlayer[]> {
  const ids = [...debuts.entries()]
    .sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0))
    .slice(0, 5)
    .map(([id]) => Number(id))
    .filter((id) => Number.isInteger(id));
  if (ids.length === 0) return [];
  const { data } = await supabase
    .from("players")
    .select(PUBLIC_PLAYER_COLUMNS)
    .in("player_id", ids);
  const directory = await loadPlayerDirectory();
  const byId = new Map<string, AvatarPlayer>(
    ((data ?? []) as unknown as AvatarPlayer[]).map((p) => [
      String(p.player_id),
      applyPlayerIdentity(p, directory),
    ]),
  );
  return ids.map((id) => byId.get(String(id))).filter((p): p is AvatarPlayer => !!p);
}

const initialsOf = (p: AvatarPlayer) =>
  (p.nickname || p.name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

async function fetchHomeStats(): Promise<HomeStatsData> {
  const now = new Date();
  const yearStart = `${now.getFullYear()}-01-01`;
  const months = lastTwelveMonths(now);
  const firstMonthDate = `${months[0].key}-01`;

  const [
    { count: players },
    debuts,
    { count: matches },
    { data: recentMatchDates },
    { count: sets },
    { count: bagels },
    games,
  ] = await Promise.all([
    // Only public columns are granted to the browser (privacy lockdown), so never select "*".
    supabase.from("players").select("player_id", { count: "exact", head: true }),
    fetchPlayerDebuts(),
    supabase
      .from("matches")
      .select("*", { count: "exact", head: true })
      .eq("status", "completed"),
    supabase
      .from("matches")
      .select("date_local")
      .eq("status", "completed")
      .gte("date_local", firstMonthDate),
    supabase.from("match_sets").select("*", { count: "exact", head: true }),
    supabase
      .from("match_sets")
      .select("*", { count: "exact", head: true })
      .or(
        "and(team_1_games.eq.6,team_2_games.eq.0),and(team_1_games.eq.0,team_2_games.eq.6)",
      ),
    fetchTotalGames(),
  ]);

  const recentPlayers = await fetchRecentDebutAvatars(debuts);
  let debutedThisYear = 0;
  for (const date of debuts.values()) if (date >= yearStart) debutedThisYear += 1;

  const byKey = new Map(months.map((m) => [m.key, m]));
  for (const row of recentMatchDates ?? []) {
    const key = row?.date_local?.slice(0, 7);
    const bucket = key ? byKey.get(key) : undefined;
    if (bucket) bucket.count += 1;
  }

  return {
    players: players ?? 0,
    debutedThisYear,
    recentPlayers,
    matches: matches ?? 0,
    matchesByMonth: months,
    sets: sets ?? 0,
    games,
    bagels: bagels ?? 0,
  };
}

// ─── Count-up animation ───────────────────────────────────────────────────────

function useCountUp(target: number | null, durationMs = 1200): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (target == null) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // Reduced motion (or nothing to count): jump to the final value on the first frame.
    const duration = reduceMotion || target === 0 ? 0 : durationMs;
    let frame = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = duration <= 0 ? 1 : Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3); // ease-out cubic
      setValue(Math.round(target * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function AvatarStack({
  players,
  total,
  canSeePrivatePhotos,
}: {
  players: AvatarPlayer[];
  total: number;
  canSeePrivatePhotos: boolean;
}) {
  const extra = Math.max(0, total - players.length);
  const circle = "h-8 w-8 rounded-full border-2 border-[#0E1523]";
  return (
    <div className="flex items-center">
      {players.map((p, i) => {
        const label = p.nickname || p.name || "?";
        const overlap = i > 0 ? "-ml-2.5" : "";
        // Photos are member-only (see src/lib/playerPrivacy.ts).
        const photo =
          p.image_link && p.image_link !== "null" && canSeePrivatePhotos
            ? p.image_link
            : null;
        return photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={p.player_id}
            src={photo}
            alt={label}
            title={label}
            referrerPolicy="no-referrer"
            className={`${circle} ${overlap} object-cover bg-[#22304a]`}
          />
        ) : (
          <span
            key={p.player_id}
            title={label}
            className={`${circle} ${overlap} inline-flex items-center justify-center bg-[#22304a] text-[10px] font-black text-white/80`}
          >
            {initialsOf(p)}
          </span>
        );
      })}
      {extra > 0 && (
        <span className="-ml-2.5 inline-flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-[#0E1523] bg-[#00C8DC]/15 px-2 text-[10px] font-black text-[#00C8DC]">
          +{fmt(extra)}
        </span>
      )}
    </div>
  );
}

function MonthBars({ months }: { months: MonthBucket[] }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <div className="flex h-8 items-end gap-1" aria-hidden="true">
      {months.map((m, i) => {
        const isCurrent = i === months.length - 1;
        const pct = m.count === 0 ? 6 : Math.max(12, (m.count / max) * 100);
        return (
          <div
            key={m.key}
            title={`${m.label}: ${m.count} matches`}
            style={{ height: `${pct}%` }}
            className={`flex-1 rounded-sm transition-colors ${
              isCurrent
                ? "bg-[#00C8DC]"
                : "bg-[#00C8DC]/25 group-hover:bg-[#00C8DC]/40"
            }`}
          />
        );
      })}
    </div>
  );
}

function SetsGlyph() {
  // Three mini "set score" chips — decorative.
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {["6-0", "6-4", "7-6"].map((s) => (
        <span
          key={s}
          className={`rounded-md border px-2 py-1 text-[10px] font-black tracking-wider ${
            s === "6-0"
              ? "border-[#00C8DC]/40 bg-[#00C8DC]/15 text-[#00C8DC]"
              : "border-[#687FA3]/20 bg-[#0E1523]/60 text-[#687FA3]"
          }`}
        >
          {s}
        </span>
      ))}
    </div>
  );
}

// ─── Card shell ───────────────────────────────────────────────────────────────

const cardClass =
  "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#00C8DC]/10 " +
  "bg-gradient-to-br from-[#162032]/95 to-[#0E1523]/90 backdrop-blur-sm p-5 sm:p-6 shadow-2xl " +
  "transition-all duration-300";

const linkedCardClass =
  " cursor-pointer hover:-translate-y-0.5 hover:border-[#00C8DC]/40 hover:shadow-[0_0_30px_-8px_rgba(0,200,220,0.35)] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1523]";

function StatCard({
  label,
  value,
  visual,
  footer,
  href,
  loading,
}: {
  label: string;
  value: number;
  visual: ReactNode;
  footer: ReactNode;
  href?: string;
  loading: boolean;
}) {
  const body = (
    <>
      {/* top accent line */}
      <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#00C8DC]/60 to-transparent" />

      <div className="flex items-start justify-between">
        <span className="text-[#687FA3] font-black text-[10px] uppercase tracking-[0.2em]">
          {label}
        </span>
        {href && (
          <ArrowUpRight className="h-4 w-4 text-[#687FA3] transition-all group-hover:text-[#00C8DC] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        )}
      </div>

      <div className="mt-2 text-4xl md:text-5xl font-black tracking-tighter tabular-nums">
        {loading ? (
          <span className="inline-flex h-10 md:h-12 w-24 animate-pulse rounded-md bg-[#687FA3]/30 align-middle" />
        ) : (
          fmt(value)
        )}
      </div>

      <div className="mt-4 flex h-8 items-end">
        {loading ? (
          <span className="h-8 w-full animate-pulse rounded-md bg-[#687FA3]/15" />
        ) : (
          <div className="w-full">{visual}</div>
        )}
      </div>

      <div className="mt-3 min-h-[1.25rem] text-xs font-semibold text-[#687FA3]">
        {loading ? (
          <span className="inline-flex h-3 w-32 animate-pulse rounded bg-[#687FA3]/20" />
        ) : (
          footer
        )}
      </div>
    </>
  );

  return href ? (
    <Link href={href} className={cardClass + linkedCardClass}>
      {body}
    </Link>
  ) : (
    <div className={cardClass}>{body}</div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function HomeStats({
  canSeePrivatePhotos = false,
}: {
  /** True when the viewer is a signed-in league member (linked player). */
  canSeePrivatePhotos?: boolean;
}) {
  const [data, setData] = useState<HomeStatsData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchHomeStats()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => console.error("[home] failed to load stats", err));
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = data === null;
  const players = useCountUp(data?.players ?? null);
  const matches = useCountUp(data?.matches ?? null);
  const sets = useCountUp(data?.sets ?? null);

  const thisMonth = data?.matchesByMonth.at(-1)?.count ?? 0;
  const year = new Date().getFullYear();

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
      <StatCard
        label="Players"
        href="/players"
        loading={loading}
        value={players}
        visual={
          <AvatarStack
            players={data?.recentPlayers ?? []}
            total={data?.players ?? 0}
            canSeePrivatePhotos={canSeePrivatePhotos}
          />
        }
        footer={
          <>
            <span className="text-[#00C8DC]">+{fmt(data?.debutedThisYear ?? 0)}</span> new in {year}
          </>
        }
      />
      <StatCard
        label="Matches"
        href="/matches"
        loading={loading}
        value={matches}
        visual={<MonthBars months={data?.matchesByMonth ?? []} />}
        footer={
          <>
            <span className="text-[#00C8DC]">{fmt(thisMonth)}</span> this month
          </>
        }
      />
      <StatCard
        label="Sets played"
        loading={loading}
        value={sets}
        visual={<SetsGlyph />}
        footer={
          <>
            {fmt(data?.games ?? 0)} games ·{" "}
            <span className="text-[#00C8DC]">{fmt(data?.bagels ?? 0)}</span> bagels (6-0)
          </>
        }
      />
    </div>
  );
}
