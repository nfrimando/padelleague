"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";
import { usePlayers } from "@/lib/usePlayers";
import { useEventStats } from "@/lib/useEventStats";
import { eventStandings, type StandingRow } from "@/lib/eventStats";
import { ymd } from "@/lib/matchIndex";
import type { EventSignupStatus } from "@/lib/eventSignupStatus";
import type { Event, Player } from "@/lib/types";
import { displayStatus, eventYear } from "./eventDisplay";
import {
  EventCard,
  EventCardSkeleton,
  FeaturedEventCard,
  LatestEventCard,
  type ViewerEventState,
} from "./EventCards";

type MySignups = {
  statusByEvent?: Record<string, EventSignupStatus>;
  pendingInviteEventIds?: number[];
};

/**
 * Every published event: open, live and upcoming ones as large cards on top,
 * the most recently finished one as a large "Latest event" card with its top
 * 3, then the rest of the history grouped by year with match and player counts and the
 * player with the most wins. Stats come from the cached match index (src/lib/useEventStats.ts).
 * Events are created by admins (Admin › Events).
 */
export default function EventsPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [viewer, setViewer] = useState<Map<number, ViewerEventState>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => ymd(new Date()));

  const { matches, summaries, rosters, rostersLoading } = useEventStats();
  const { players } = usePlayers();
  const playersById = useMemo(
    () => new Map<string, Player>(players.map((p) => [String(p.player_id), p])),
    [players],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        const [eventsRes, mineRes] = await Promise.all([
          fetch("/api/events"),
          token
            ? fetch("/api/events/my-signups", { headers: { Authorization: `Bearer ${token}` } })
            : Promise.resolve(null),
        ]);
        const json = (await eventsRes.json()) as { error?: string; events?: Event[] };
        const mine = mineRes?.ok ? ((await mineRes.json()) as MySignups) : null;
        if (cancelled) return;
        if (!eventsRes.ok) {
          setError(json.error ?? "Failed to load events.");
          return;
        }
        setEvents(json.events ?? []);

        const next = new Map<number, ViewerEventState>();
        for (const [id, status] of Object.entries(mine?.statusByEvent ?? {})) {
          next.set(Number(id), { status, invitePending: false });
        }
        for (const id of mine?.pendingInviteEventIds ?? []) {
          next.set(id, { status: next.get(id)?.status ?? null, invitePending: true });
        }
        setViewer(next);
      } catch {
        if (!cancelled) setError("Failed to load events.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { featured, latest, byYear, totalMatches } = useMemo(() => {
    const sorted = [...events].sort((a, b) =>
      (b.start_date ?? "").localeCompare(a.start_date ?? ""),
    );
    const featured: { event: Event; status: ReturnType<typeof displayStatus> }[] = [];
    const past: Event[] = [];
    for (const event of sorted) {
      const status = displayStatus(event, today);
      if (status !== "completed" || event.registration_status === "open") {
        featured.push({ event, status });
      } else {
        past.push(event);
      }
    }
    // Soonest first among the featured.
    featured.reverse();
    // The finished event that ended last gets the big card.
    const ended = (e: Event) => e.end_date ?? e.start_date ?? "";
    const latest = past.reduce<Event | null>(
      (best, e) => (!best || ended(e) > ended(best) ? e : best),
      null,
    );
    const byYear = new Map<string, Event[]>();
    for (const event of past) {
      if (event === latest) continue;
      const year = eventYear(event);
      byYear.set(year, [...(byYear.get(year) ?? []), event]);
    }
    let totalMatches = 0;
    for (const e of events) totalMatches += summaries.get(e.event_id)?.matches ?? 0;
    return { featured, latest, byYear, totalMatches };
  }, [events, today, summaries]);

  // Per event, its standings (most wins first).
  const standingsByEvent = useMemo(() => {
    const map = new Map<number, StandingRow[]>();
    if (!rosters) return map;
    for (const id of summaries.keys()) {
      map.set(id, eventStandings(matches, rosters, id));
    }
    return map;
  }, [matches, rosters, summaries]);

  // Per event, the players tied on top of its standings.
  const leadersByEvent = useMemo(() => {
    const map = new Map<number, StandingRow[]>();
    for (const [id, rows] of standingsByEvent) {
      const top = rows[0];
      if (!top) continue;
      map.set(
        id,
        rows.filter((r) => r.wins === top.wins && r.winPct === top.winPct),
      );
    }
    return map;
  }, [standingsByEvent]);

  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader activePath="/events" />

      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <div className="mb-6">
          <div className="flex h-11 items-center">
            <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white">
              Events
            </h1>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {loading
              ? "Loading events…"
              : `${events.length} event${events.length === 1 ? "" : "s"}${
                  totalMatches > 0 ? ` · ${totalMatches.toLocaleString()} matches` : ""
                }`}
          </p>
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-300">
            {error}
          </div>
        ) : loading ? (
          <div className="space-y-4">
            <EventCardSkeleton featured />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <EventCardSkeleton key={i} />
              ))}
            </div>
          </div>
        ) : events.length === 0 ? (
          <p className="text-sm text-[#687FA3]">No events yet.</p>
        ) : (
          <div className="space-y-10">
            {featured.length > 0 && (
              <section className="space-y-4">
                <SectionHeading>Now &amp; next</SectionHeading>
                <div className={`grid grid-cols-1 gap-4 ${featured.length > 1 ? "md:grid-cols-2" : ""}`}>
                  {featured.map(({ event, status }) => (
                    <FeaturedEventCard
                      key={event.event_id}
                      event={event}
                      status={status}
                      summary={summaries.get(event.event_id)}
                      viewer={viewer.get(event.event_id)}
                    />
                  ))}
                </div>
              </section>
            )}

            {latest && (
              <section className="space-y-4">
                <SectionHeading>Latest</SectionHeading>
                <LatestEventCard
                  event={latest}
                  summary={summaries.get(latest.event_id)}
                  top={(standingsByEvent.get(latest.event_id) ?? []).slice(0, 3)}
                  rostersLoading={rostersLoading}
                  playersById={playersById}
                  viewer={viewer.get(latest.event_id)}
                />
              </section>
            )}

            {Array.from(byYear.entries()).map(([year, list]) => (
              <section key={year} className="space-y-3">
                <SectionHeading>
                  {year}
                  <span className="ml-2 text-[#687FA3]/60">{list.length}</span>
                </SectionHeading>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {list.map((event) => (
                    <EventCard
                      key={event.event_id}
                      event={event}
                      status={displayStatus(event, today)}
                      summary={summaries.get(event.event_id)}
                      leaders={leadersByEvent.get(event.event_id)}
                      rostersLoading={rostersLoading}
                      playersById={playersById}
                      viewer={viewer.get(event.event_id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
      {children}
    </h2>
  );
}
