"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Search } from "lucide-react";
import { compareMatchesDesc, type IndexedMatch } from "@/lib/matchIndex";
import { useMatchDetails, useMatchIndex, usePlayerMatchIndex } from "@/lib/useMatchIndex";
import { replaceParams } from "@/lib/urlParams";
import type { MatchWithTeams } from "@/lib/types";
import { Button, Chip, Notice, SectionTitle, inputCls } from "../ui";
import { playerLabel, useEventOptions, usePlayerOptions } from "../useAdminLookups";
import { MatchSheet } from "./MatchSheet";
import { NewMatchSheet } from "./NewMatchSheet";
import { matchTypeLabel, todayLocal } from "./matchForm";
import { daysAgo, formatMatchDate, statusTone } from "./matchDisplay";

const PAGE = 30;

/**
 * Admin › Matches. Scheduled matches that have been played come first (they need a result), then
 * upcoming ones, then recent results. A row opens the match sheet; "New match" opens the form.
 */
export function MatchesTab() {
  const searchParams = useSearchParams();
  const openId = Number(searchParams.get("match")) || null;
  const creating = searchParams.get("new") === "1";
  const setOpen = (updates: Record<string, string | null>) => replaceParams(searchParams, updates);

  const { matches, loading, error } = useMatchIndex();
  const { options: eventOptions } = useEventOptions();
  const { options: players } = usePlayerOptions();
  const [flash, setFlash] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const today = todayLocal();
  const q = query.trim().toLowerCase();
  const { playerIndex } = usePlayerMatchIndex(q.length > 0);

  const { needsResult, upcoming, recent, recentTotal } = useMemo(() => {
    const scheduled = matches.filter((m) => m.status === "scheduled");
    const byDateAsc = (a: IndexedMatch, b: IndexedMatch) =>
      (a.date_local ?? "9999").localeCompare(b.date_local ?? "9999") ||
      (a.time_local ?? "").localeCompare(b.time_local ?? "");

    let done = matches.filter((m) => m.status !== "scheduled");
    if (eventFilter) done = done.filter((m) => String(m.event_id) === eventFilter);
    if (q) {
      const ids = new Set(
        players
          .filter((p) => `${p.name} ${p.nickname}`.toLowerCase().includes(q))
          .flatMap((p) => Array.from(playerIndex?.get(p.id)?.keys() ?? [])),
      );
      done = done.filter((m) => ids.has(m.match_id));
    }
    done.sort(compareMatchesDesc);

    return {
      needsResult: scheduled.filter((m) => m.date_local && m.date_local <= today).sort(byDateAsc),
      upcoming: scheduled.filter((m) => !m.date_local || m.date_local > today).sort(byDateAsc),
      recent: done.slice(0, limit),
      recentTotal: done.length,
    };
  }, [matches, today, eventFilter, q, players, playerIndex, limit]);

  const visibleIds = useMemo(
    () => [...needsResult, ...upcoming, ...recent].map((m) => m.match_id),
    [needsResult, upcoming, recent],
  );
  const { matches: details } = useMatchDetails(visibleIds);
  const detailById = useMemo(() => new Map(details.map((d) => [Number(d.match_id), d])), [details]);
  const eventName = useMemo(() => new Map(eventOptions.map((e) => [e.id, e.label])), [eventOptions]);

  const done = (message: string) => {
    setFlash(message);
    setOpen({ match: null, new: null });
  };

  const row = (m: IndexedMatch, overdue?: boolean) => (
    <MatchRow
      key={m.match_id}
      index={m}
      detail={detailById.get(m.match_id) ?? null}
      eventLabel={m.event_id ? eventName.get(String(m.event_id)) ?? null : null}
      overdueDays={overdue && m.date_local ? daysAgo(m.date_local, today) : null}
      onOpen={() => setOpen({ match: String(m.match_id), new: null })}
    />
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Matches</h2>
          <p className="text-xs text-slate-400">
            {loading ? "Loading…" : `${needsResult.length} need a result · ${upcoming.length} upcoming`}
          </p>
        </div>
        <Button variant="primary" onClick={() => setOpen({ new: "1", match: null })}>
          <Plus className="h-4 w-4" /> New match
        </Button>
      </div>

      {flash && (
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <Notice tone="success">{flash}</Notice>
          </div>
          <button type="button" onClick={() => setFlash(null)} className="pt-2 text-xs text-slate-500 hover:text-white">
            Dismiss
          </button>
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}

      {needsResult.length > 0 && (
        <section className="space-y-2">
          <SectionTitle count={needsResult.length}>Needs result</SectionTitle>
          <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-amber-400/20">
            {needsResult.map((m) => row(m, true))}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="space-y-2">
          <SectionTitle count={upcoming.length}>Upcoming</SectionTitle>
          <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800">
            {upcoming.map((m) => row(m))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <SectionTitle count={recentTotal}>Results</SectionTitle>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
              placeholder="Find by player…"
              className={`${inputCls} pl-8`}
            />
          </div>
          <select
            value={eventFilter}
            onChange={(e) => {
              setEventFilter(e.target.value);
              setLimit(PAGE);
            }}
            className={`${inputCls} sm:w-56`}
          >
            <option value="">All events</option>
            {eventOptions.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </div>
        {recent.length === 0 && !loading ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-500">
            No matches found.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800">
            {recent.map((m) => row(m))}
          </ul>
        )}
        {recentTotal > recent.length && (
          <div className="flex justify-center pt-1">
            <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({recentTotal - recent.length} left)
            </Button>
          </div>
        )}
      </section>

      {creating && (
        <NewMatchSheet
          onClose={() => setOpen({ new: null })}
          onCreated={(_id, message) => done(message)}
        />
      )}
      {openId && !creating && (
        <MatchSheet matchId={openId} onClose={() => setOpen({ match: null })} onDone={done} />
      )}
    </div>
  );
}

function MatchRow({
  index,
  detail,
  eventLabel,
  overdueDays,
  onOpen,
}: {
  index: IndexedMatch;
  detail: MatchWithTeams | null;
  eventLabel: string | null;
  overdueDays: number | null;
  onOpen: () => void;
}) {
  const team = (n: number) => detail?.teams.find((t) => t.team_number === n);
  const names = (n: number) => {
    const t = team(n);
    return t ? `${playerLabel(t.player_1)} & ${playerLabel(t.player_2)}` : "…";
  };
  const sets = (detail?.sets ?? []).slice().sort((a, b) => a.set_number - b.set_number);
  const scoreLine = sets.map((s) => `${s.team_1_games}–${s.team_2_games}`).join("  ");

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-800/40 focus-visible:bg-slate-800/40 focus-visible:outline-none sm:px-4"
      >
        <div className="w-24 shrink-0 text-xs text-slate-400 sm:w-32">
          <div className="text-slate-200">{formatMatchDate(index.date_local)}</div>
          <div className="truncate">
            {index.time_local ? index.time_local.slice(0, 5) : ""}
            {index.time_local && index.venue ? " · " : ""}
            {index.venue ?? ""}
          </div>
        </div>
        <div className="min-w-0 flex-1 text-sm">
          {[1, 2].map((n) => (
            <div
              key={n}
              className={`truncate ${index.winner_team === n ? "font-semibold text-white" : "text-slate-300"}`}
            >
              {names(n)}
            </div>
          ))}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {(detail?.pending_report || detail?.created_by_player_id) && (
            <span className="flex gap-1">
              {detail?.pending_report && (
                <Chip tone={detail.pending_report.status === "disputed" ? "rose" : "amber"}>
                  {detail.pending_report.status === "disputed" ? "disputed" : "to confirm"}
                </Chip>
              )}
              {detail?.created_by_player_id && <Chip tone="slate">by member</Chip>}
            </span>
          )}
          {index.status === "scheduled" ? (
            overdueDays !== null && overdueDays > 0 ? (
              <Chip tone="amber">{overdueDays === 1 ? "yesterday" : `${overdueDays}d ago`}</Chip>
            ) : overdueDays === 0 ? (
              <Chip tone="cyan">today</Chip>
            ) : (
              <Chip tone="sky">scheduled</Chip>
            )
          ) : index.status === "completed" ? (
            <span className="font-mono text-xs text-slate-300">{scoreLine}</span>
          ) : (
            <Chip tone={statusTone(index)}>{index.status}</Chip>
          )}
          <span className="hidden text-[11px] text-slate-500 sm:block">
            {[eventLabel, matchTypeLabel(index.type)].filter(Boolean).join(" · ")}
          </span>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />
      </button>
    </li>
  );
}
