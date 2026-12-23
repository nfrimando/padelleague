"use client";

import { useEffect, useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import MatchCard from "@/components/MatchCard";
import { useMatchDetails } from "@/lib/useMatchIndex";
import {
  dayCounts,
  monthCounts,
  monthKey,
  monthRange,
  parseYmd,
  shiftMonth,
  ymd,
  type IndexedMatch,
} from "@/lib/matchIndex";
import { DayHeader, MatchCardSkeleton, dayHeading } from "./MatchFeed";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const monthLabel = (month: string, style: "long" | "short" = "long") =>
  parseYmd(`${month}-01`).toLocaleDateString("en-US", {
    month: style,
    ...(style === "long" ? { year: "numeric" } : {}),
  });

function heatClass(count: number): string {
  if (count === 0) return "bg-[#162032]/40 text-[#687FA3]/60";
  if (count === 1) return "bg-[#00C8DC]/15 text-white";
  if (count <= 3) return "bg-[#00C8DC]/35 text-white";
  return "bg-[#00C8DC]/60 text-[#0E1523] shadow-[0_0_14px_rgba(0,200,220,0.35)]";
}

/**
 * Month heat calendar: a strip of month bars to jump around, a month grid
 * where each day glows by its match count, and the selected day's matches.
 * Month and day live in the URL (`?month=`, `?day=`).
 */
export default function MatchCalendar({
  matches,
  today,
  month,
  day,
  onSelect,
  seasonLabel,
  highlightPlayerId,
}: {
  matches: IndexedMatch[];
  today: string;
  month: string | null;
  day: string | null;
  onSelect: (month: string, day: string | null) => void;
  seasonLabel: (eventId: number | null) => string | undefined;
  highlightPlayerId?: string;
}) {
  const todayMonth = monthKey(today);

  // ── Months ────────────────────────────────────────────────────────────────
  const counts = useMemo(() => monthCounts(matches), [matches]);
  const months = useMemo(() => {
    const keys = Array.from(counts.keys()).sort();
    const first = keys[0] ?? todayMonth;
    const last = keys[keys.length - 1] ?? todayMonth;
    return monthRange(first, last > todayMonth ? last : todayMonth);
  }, [counts, todayMonth]);
  const maxMonthCount = Math.max(1, ...counts.values());

  const latestMonth = useMemo(() => {
    const dated = matches.find((m) => m.date_local && m.date_local <= today);
    return dated?.date_local ? monthKey(dated.date_local) : todayMonth;
  }, [matches, today, todayMonth]);
  const activeMonth = month ?? (counts.get(todayMonth) ? todayMonth : latestMonth);
  const firstMonth = months[0] ?? activeMonth;
  const lastMonth = months[months.length - 1] ?? activeMonth;

  // ── Days ──────────────────────────────────────────────────────────────────
  const days = useMemo(() => dayCounts(matches, activeMonth), [matches, activeMonth]);
  const monthMatches = useMemo(
    () => matches.filter((m) => m.date_local && monthKey(m.date_local) === activeMonth),
    [matches, activeMonth],
  );
  const selectedDay = useMemo(() => {
    if (day && monthKey(day) === activeMonth) return day;
    const withMatches = Array.from(days.keys()).sort();
    const past = withMatches.filter((d) => d <= today);
    return past[past.length - 1] ?? withMatches[withMatches.length - 1] ?? null;
  }, [day, activeMonth, days, today]);

  const { matches: details, loading } = useMatchDetails(
    useMemo(() => monthMatches.map((m) => m.match_id), [monthMatches]),
  );
  const byId = useMemo(
    () => new Map(details.map((m) => [Number(m.match_id), m])),
    [details],
  );

  // ── Month stats ───────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const players = new Set<string>();
    let bagels = 0;
    for (const row of monthMatches) {
      const match = byId.get(row.match_id);
      if (!match) continue;
      for (const team of match.teams) {
        for (const p of [team.player_1, team.player_2]) {
          if (p?.player_id != null) players.add(String(p.player_id));
        }
      }
      for (const set of match.sets ?? []) {
        const a = set.team_1_games;
        const b = set.team_2_games;
        if ((a === 6 && b === 0) || (a === 0 && b === 6)) bagels += 1;
      }
    }
    let busiest: { date: string; count: number } | null = null;
    for (const [date, c] of days) {
      if (!busiest || c.count > busiest.count) busiest = { date, count: c.count };
    }
    return { players: players.size, bagels, busiest };
  }, [monthMatches, byId, days]);
  const detailsReady = !loading;

  // ── Grid cells (Monday first) ─────────────────────────────────────────────
  const firstOfMonth = parseYmd(`${activeMonth}-01`);
  const leading = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(firstOfMonth.getFullYear(), firstOfMonth.getMonth() + 1, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${activeMonth}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  // ── Keyboard: arrows move the selected day, across months too ────────────
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  const focusPending = useRef(false);
  useEffect(() => {
    if (!focusPending.current || !selectedDay) return;
    focusPending.current = false;
    cellRefs.current.get(selectedDay)?.focus();
  }, [selectedDay]);

  const moveDay = (delta: number) => {
    const base = selectedDay ?? `${activeMonth}-01`;
    const d = parseYmd(base);
    d.setDate(d.getDate() + delta);
    const next = ymd(d);
    const nextMonth = monthKey(next);
    if (nextMonth < firstMonth || nextMonth > lastMonth) return;
    focusPending.current = true;
    onSelect(nextMonth, next);
  };

  // ── Month strip: keep the active month in view ────────────────────────────
  const stripRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    const strip = stripRef.current;
    const bar = barRefs.current.get(activeMonth);
    if (!strip || !bar) return;
    strip.scrollTo({
      left: bar.offsetLeft - strip.clientWidth / 2 + bar.clientWidth / 2,
      behavior: "smooth",
    });
  }, [activeMonth, months.length]);

  const dayRows = selectedDay
    ? monthMatches
        .filter((m) => m.date_local === selectedDay)
        .slice()
        .reverse() // index is newest first; a day reads earliest first
    : [];

  const navButton =
    "flex h-9 w-9 items-center justify-center rounded-full border border-[#687FA3]/20 bg-[#0E1523] text-[#687FA3] transition-colors hover:border-[#00C8DC]/40 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-[#687FA3]/20 disabled:hover:text-[#687FA3]";

  return (
    <div>
      {/* Month bars */}
      <div className="rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 px-3 pt-3 pb-2">
        <div
          ref={stripRef}
          className="flex items-end gap-1 overflow-x-auto pb-1"
          style={{ scrollbarWidth: "none" }}
        >
          {months.map((m) => {
            const count = counts.get(m) ?? 0;
            const selected = m === activeMonth;
            const isJanuary = m.endsWith("-01") || m === months[0];
            return (
              <button
                key={m}
                ref={(el) => {
                  if (el) barRefs.current.set(m, el);
                  else barRefs.current.delete(m);
                }}
                type="button"
                onClick={() => onSelect(m, null)}
                title={`${monthLabel(m)} · ${count} match${count === 1 ? "" : "es"}`}
                aria-label={`${monthLabel(m)}, ${count} matches`}
                aria-pressed={selected}
                className="group flex w-7 shrink-0 flex-col items-center gap-1 rounded-md pt-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
              >
                <span className="flex h-12 w-full items-end justify-center">
                  <span
                    className={`w-4 rounded-sm transition-colors ${
                      selected
                        ? "bg-[#00C8DC] shadow-[0_0_10px_rgba(0,200,220,0.5)]"
                        : count > 0
                          ? "bg-[#00C8DC]/25 group-hover:bg-[#00C8DC]/50"
                          : "bg-[#687FA3]/15 group-hover:bg-[#687FA3]/30"
                    }`}
                    style={{ height: `${Math.max(3, (count / maxMonthCount) * 48)}px` }}
                  />
                </span>
                <span
                  className={`text-[9px] font-black uppercase ${
                    selected ? "text-[#00C8DC]" : "text-[#687FA3]/70"
                  }`}
                >
                  {monthLabel(m, "short").charAt(0)}
                </span>
                <span className="h-3 text-[9px] font-bold text-[#687FA3]/60">
                  {isJanuary ? `'${m.slice(2, 4)}` : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
        {/* Month card */}
        <div className="rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-4">
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 flex-1 truncate text-lg font-black italic uppercase tracking-tighter text-white">
              {monthLabel(activeMonth)}
            </h2>
            {activeMonth !== todayMonth && (
              <button
                type="button"
                onClick={() => onSelect(todayMonth, null)}
                className="h-9 rounded-full border border-[#687FA3]/20 bg-[#0E1523] px-3 text-[10px] font-black uppercase tracking-widest text-[#687FA3] transition-colors hover:border-[#00C8DC]/40 hover:text-[#00C8DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
              >
                Today
              </button>
            )}
            <button
              type="button"
              aria-label="Previous month"
              disabled={activeMonth <= firstMonth}
              onClick={() => onSelect(shiftMonth(activeMonth, -1), null)}
              className={navButton}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Next month"
              disabled={activeMonth >= lastMonth}
              onClick={() => onSelect(shiftMonth(activeMonth, 1), null)}
              className={navButton}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Stats */}
          <dl className="mt-3 grid grid-cols-4 gap-2">
            {[
              ["Matches", String(monthMatches.length)],
              ["Players", detailsReady ? String(stats.players) : "–"],
              ["Bagels", detailsReady ? String(stats.bagels) : "–"],
              [
                "Busiest",
                stats.busiest
                  ? `${parseYmd(stats.busiest.date).toLocaleDateString("en-US", { weekday: "short" })} ${Number(stats.busiest.date.slice(8))}`
                  : "–",
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-[#0E1523]/70 px-2 py-2 text-center">
                <dt className="text-[9px] font-black uppercase tracking-widest text-[#687FA3]">
                  {label}
                </dt>
                <dd className="mt-0.5 truncate text-base font-black tabular-nums text-white">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {/* Heat grid */}
          <div className="mt-4 grid grid-cols-7 gap-1.5" aria-hidden="true">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="text-center text-[9px] font-black uppercase tracking-widest text-[#687FA3]/70"
              >
                {w.charAt(0)}
                <span className="hidden sm:inline">{w.slice(1)}</span>
              </div>
            ))}
          </div>
          <div
            role="group"
            aria-label={`Matches in ${monthLabel(activeMonth)}`}
            onKeyDown={(e) => {
              const delta =
                e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" ? -7 : e.key === "ArrowDown" ? 7 : 0;
              if (!delta) return;
              e.preventDefault();
              moveDay(delta);
            }}
            className="mt-1.5 grid grid-cols-7 gap-1.5"
          >
            {cells.map((date, i) => {
              if (!date) return <div key={`blank-${i}`} aria-hidden="true" />;
              const entry = days.get(date);
              const count = entry?.count ?? 0;
              const selected = date === selectedDay;
              const isToday = date === today;
              return (
                <button
                  key={date}
                  ref={(el) => {
                    if (el) cellRefs.current.set(date, el);
                    else cellRefs.current.delete(date);
                  }}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${dayHeading(date, today)}: ${count} match${count === 1 ? "" : "es"}${entry?.scheduled ? `, ${entry.scheduled} scheduled` : ""}`}
                  tabIndex={selected || (!selectedDay && date.endsWith("-01")) ? 0 : -1}
                  onClick={() => onSelect(activeMonth, date)}
                  className={`relative aspect-square rounded-lg p-1 text-left transition-[background-color,box-shadow] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${heatClass(count)} ${
                    selected
                      ? "ring-2 ring-[#00C8DC] ring-offset-2 ring-offset-[#162032]"
                      : isToday
                        ? "ring-1 ring-white/40"
                        : "hover:ring-1 hover:ring-[#00C8DC]/40"
                  }`}
                >
                  <span className="block text-[11px] font-black leading-none sm:text-xs">
                    {Number(date.slice(8))}
                  </span>
                  {count > 0 && (
                    <span className="absolute bottom-1 right-1.5 text-[10px] font-black leading-none tabular-nums opacity-80">
                      {count}
                    </span>
                  )}
                  {entry?.scheduled ? (
                    <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.8)]" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-3 flex items-center justify-end gap-1.5 text-[9px] font-bold uppercase tracking-widest text-[#687FA3]/70">
            Less
            {[0, 1, 2, 4].map((n) => (
              <span key={n} className={`h-3 w-3 rounded-[3px] ${heatClass(n)} shadow-none`} />
            ))}
            More
            <span className="ml-3 h-1.5 w-1.5 rounded-full bg-sky-300" />
            Scheduled
          </div>
        </div>

        {/* Day panel */}
        <div className="min-w-0">
          {selectedDay ? (
            <>
              <DayHeader label={dayHeading(selectedDay, today)} matches={dayRows} />
              {dayRows.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">
                  No matches on this day.
                </div>
              ) : (
                <div className="space-y-3">
                  {dayRows.map((row) => {
                    const match = byId.get(row.match_id);
                    return match ? (
                      <MatchCard
                        key={row.match_id}
                        match={match}
                        seasonLabel={seasonLabel(match.event_id)}
                        highlightPlayerId={highlightPlayerId}
                      />
                    ) : (
                      <MatchCardSkeleton key={row.match_id} />
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">
              No matches in {monthLabel(activeMonth)}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
