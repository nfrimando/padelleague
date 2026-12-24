"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { supabase } from "@/lib/supabase";
import { checkIsAdmin } from "@/lib/adminCheck";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import { usePlayers } from "@/lib/usePlayers";
import { useEventStats } from "@/lib/useEventStats";
import { eventStandings } from "@/lib/eventStats";
import { compareMatchesDesc, ymd } from "@/lib/matchIndex";
import { isEventRated } from "@/lib/eventRatedStatus";
import type { Event, Player } from "@/lib/types";
import { displayStatus, eventName } from "../eventDisplay";
import EventHero from "./EventHero";
import EventSignupSection from "./EventSignupSection";
import EventStats from "./EventStats";
import EventStandings from "./EventStandings";
import EventMatches from "./EventMatches";
import EventRoster from "./EventRoster";
import { useEventSignups } from "./useEventSignups";

const LATEST_MATCHES = 6;

/**
 * One event: hero, signup (while open), stats, standings, the
 * latest matches and the roster. Stats come from the cached match index;
 * editing and signup management live in Admin › Events.
 */
export default function EventDetailPage() {
  const eventId = useParams().event_id as string;
  const { player, isLinked } = useCurrentPlayer();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [today] = useState(() => ymd(new Date()));

  const signups = useEventSignups(eventId);
  const { matches, summaries, rosters, rostersLoading } = useEventStats();
  const { players } = usePlayers();
  const playersById = useMemo(
    () => new Map<string, Player>(players.map((p) => [String(p.player_id), p])),
    [players],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const res = await fetch(`/api/events/${eventId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!active) return;
      if (res.status === 404) setNotFound(true);
      else if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error ?? "Failed to load event.");
      } else setEvent(((await res.json()) as { event: Event }).event);
      setLoading(false);
      const userId = data.session?.user.id;
      if (userId && active) setIsAdmin(await checkIsAdmin(supabase, userId));
    })();
    return () => {
      active = false;
    };
  }, [eventId]);

  const numericId = Number(eventId);
  const summary = summaries.get(numericId);
  const { decidedIds, latestIds } = useMemo(() => {
    const own = matches.filter((m) => m.event_id === numericId && m.status !== "cancelled");
    own.sort(compareMatchesDesc);
    return {
      decidedIds: own
        .filter((m) => m.status === "completed" || m.status === "forfeit")
        .map((m) => m.match_id),
      latestIds: own.slice(0, LATEST_MATCHES).map((m) => m.match_id),
    };
  }, [matches, numericId]);
  const standings = useMemo(
    () => (rosters ? eventStandings(matches, rosters, numericId) : []),
    [matches, rosters, numericId],
  );

  const data = signups.data;
  const viewerInvolved = Boolean(
    (data?.viewerSignup && data.viewerSignup.status !== "cancelled") || data?.viewerIncomingInvite,
  );
  const showSignup = event !== null && (event.registration_status === "open" || viewerInvolved);
  const roster = data?.roster ?? [];

  return (
    <div className="min-h-screen bg-[#0E1523]">
      <SiteHeader activePath="/events" />

      <main className="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:px-6 sm:pb-12">
        {loading ? (
          <div className="space-y-4">
            <div className="h-11" />
            <div className="h-72 animate-pulse rounded-3xl bg-[#162032]/60" />
          </div>
        ) : notFound ? (
          <p className="py-20 text-center text-sm text-[#687FA3]">
            This event doesn&apos;t exist or isn&apos;t available.
          </p>
        ) : error || !event ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-300">
            {error ?? "Failed to load event."}
          </div>
        ) : (
          <div className="space-y-8">
            <EventHero event={event} status={displayStatus(event, today)} isAdmin={isAdmin} />

            {showSignup && (
              <div className="space-y-3">
                <EventSignupSection
                  event={event}
                  signups={signups}
                  player={player}
                  isLinked={isLinked}
                />
              </div>
            )}

            {summary && summary.matches + summary.scheduled > 0 && (
              <EventStats
                summary={summary}
                decidedMatchIds={decidedIds}
                rostersLoading={rostersLoading}
              />
            )}

            {summary && summary.matches + summary.scheduled > 0 && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                <EventStandings
                  rows={standings}
                  loading={rostersLoading}
                  playersById={playersById}
                />
                <EventMatches
                  eventId={event.event_id}
                  matchIds={latestIds}
                  total={summary.matches + summary.scheduled}
                  label={eventName(event)}
                />
              </div>
            )}

            {/* Who's in, until it's played; afterwards the standings say it. */}
            {roster.length > 0 && displayStatus(event, today) !== "completed" && (
              <EventRoster
                roster={roster}
                playerLimit={event.player_limit}
                hiddenFromOthers={!event.signup_list_visible}
              />
            )}

            <About event={event} />
          </div>
        )}
      </main>
    </div>
  );
}

function About({ event }: { event: Event }) {
  const rated = isEventRated(event);
  const ratingText = rated
    ? event.rating_details?.trim() || "Results from this event affect player ratings."
    : "This event is unrated: results don't affect player ratings.";
  const blocks = [
    event.description?.trim() ? { title: "About", text: event.description.trim() } : null,
    { title: "Ratings", text: ratingText },
  ].filter(Boolean) as { title: string; text: string }[];

  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {blocks.map((b) => (
        <div
          key={b.title}
          className={`rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-4 ${
            b.title === "About" ? "sm:col-span-2" : ""
          }`}
        >
          <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">{b.title}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#c5d2e6]">{b.text}</p>
        </div>
      ))}
    </section>
  );
}
