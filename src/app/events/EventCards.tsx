"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, Crown, Users, Swords, Trophy } from "lucide-react";
import type { Event, Player } from "@/lib/types";
import type { EventSummary, StandingRow } from "@/lib/eventStats";
import type { EventSignupStatus } from "@/lib/eventSignupStatus";
import {
  STATUS_CHIP,
  STATUS_LABEL,
  eventName,
  eventTypeLabel,
  feeLabel,
  formatDate,
  formatDateRange,
  ratingRangeLabel,
  standingsHref,
  type EventDisplayStatus,
} from "./eventDisplay";
import { PlayerAvatar, playerLabel } from "./PlayerFaces";

export type ViewerEventState = { status: EventSignupStatus | null; invitePending: boolean };

const VIEWER_CHIP: Record<Exclude<EventSignupStatus, "cancelled">, { label: string; cls: string }> = {
  accepted: { label: "You're in", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  pending_payment: { label: "You're in", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  applied: { label: "Applied", cls: "border-amber-400/30 bg-amber-400/10 text-amber-300" },
  waitlisted: { label: "Waitlisted", cls: "border-amber-400/30 bg-amber-400/10 text-amber-300" },
};

const CHIP = "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider";

function ViewerChip({ state }: { state: ViewerEventState | undefined }) {
  if (state?.status && state.status !== "cancelled") {
    const chip = VIEWER_CHIP[state.status];
    return <span className={`${CHIP} ${chip.cls}`}>{chip.label}</span>;
  }
  if (state?.invitePending) {
    return (
      <span className={`${CHIP} border-[#00C8DC]/40 bg-[#00C8DC]/15 text-[#00C8DC]`}>
        Partner invite
      </span>
    );
  }
  return null;
}

function StatusChip({ status }: { status: EventDisplayStatus }) {
  return (
    <span className={`${CHIP} ${STATUS_CHIP[status]}`}>
      {status === "live" && (
        <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-[#00C8DC] motion-safe:animate-pulse" />
      )}
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Makes the whole card a link to the event page, under any links inside it (z-10). */
function CardLink({ event }: { event: Event }) {
  return (
    <Link
      href={`/events/${event.event_id}`}
      aria-label={`View ${eventName(event)}`}
      className="absolute inset-0 z-[1] rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00C8DC]/60"
    />
  );
}

/** The event's hand-made standings page (a static HTML), when it has one. */
function StandingsLink({ event, className = "" }: { event: Event; className?: string }) {
  const href = standingsHref(event);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className={`relative z-10 inline-flex items-center gap-1.5 rounded-full border border-[#687FA3]/30 font-black text-[#c5d2e6] transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 ${className}`}
    >
      <Trophy size={13} />
      Standings
      <span aria-hidden>↗</span>
    </a>
  );
}

/** Image band, or a gradient with the event type as a watermark. */
export function EventBanner({
  event,
  className = "",
}: {
  event: Pick<Event, "image_url" | "event_type" | "name">;
  className?: string;
}) {
  if (event.image_url) {
    return (
      <div className={`relative overflow-hidden bg-[#162032] ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={event.image_url} alt={event.name ?? "Event"} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E1523] via-[#0E1523]/30 to-transparent" />
      </div>
    );
  }
  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#00C8DC]/25 via-[#162032] to-[#0E1523] ${className}`}
    >
      <span className="pointer-events-none absolute -bottom-3 right-3 select-none text-6xl font-black italic uppercase tracking-tighter text-white/[0.06] sm:text-7xl">
        {eventTypeLabel(event.event_type)}
      </span>
    </div>
  );
}

/** Large card for open, live and upcoming events. */
export function FeaturedEventCard({
  event,
  status,
  summary,
  viewer,
}: {
  event: Event;
  status: EventDisplayStatus;
  summary: EventSummary | undefined;
  viewer: ViewerEventState | undefined;
}) {
  const open = event.registration_status === "open";
  const signedUp = Boolean(viewer?.status && viewer.status !== "cancelled");
  const deadline = formatDate(event.signup_deadline);
  const facts = [
    feeLabel(event),
    event.format,
    event.player_limit ? `${event.player_limit} players` : null,
    ratingRangeLabel(event),
  ].filter(Boolean) as string[];

  return (
    <div className="group relative isolate overflow-hidden rounded-3xl border border-[#00C8DC]/20 bg-[#162032]/80 transition-colors hover:border-[#00C8DC]/45">
      <CardLink event={event} />
      <EventBanner event={event} className="h-28 sm:h-36" />
      <div className="-mt-10 relative space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusChip status={status} />
          {open && (
            <span className={`${CHIP} border-emerald-400/30 bg-emerald-400/10 text-emerald-300`}>
              Signups open
            </span>
          )}
          {event.signup_mode === "paired" && (
            <span className={`${CHIP} border-[#687FA3]/25 text-[#9fb0cc]`}>Pairs</span>
          )}
          <ViewerChip state={viewer} />
        </div>
        <div>
          <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
            {eventTypeLabel(event.event_type)}
          </div>
          <h2 className="mt-1 pr-1 text-2xl font-black italic uppercase leading-none tracking-tighter text-white sm:text-3xl">
            {eventName(event)}
          </h2>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-[#9fb0cc]">
            <CalendarDays size={14} className="text-[#687FA3]" />
            {formatDateRange(event.start_date, event.end_date)}
          </p>
        </div>
        {facts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {facts.map((f) => (
              <span
                key={f}
                className="rounded-full border border-[#687FA3]/20 bg-[#0E1523]/60 px-2.5 py-1 text-xs font-semibold text-[#c5d2e6]"
              >
                {f}
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="flex flex-wrap items-center gap-3 text-xs text-[#687FA3]">
            <StandingsLink event={event} className="px-3 py-1.5 text-xs" />
            {status === "live" && summary && summary.matches > 0
              ? `${summary.matches} matches played`
              : open && deadline
                ? `Signups close ${deadline}`
                : null}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-black transition-colors ${
              open && !signedUp
                ? "bg-[#00C8DC] text-slate-900 group-hover:bg-[#33d6e6]"
                : "border border-[#687FA3]/30 text-white group-hover:border-[#00C8DC]/50"
            }`}
          >
            {open && !signedUp ? "Sign up" : "View event"}
            <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </div>
  );
}

const PODIUM_RANK = ["text-amber-300", "text-slate-300", "text-orange-400"];

/** Large card for the most recently finished event: stats and its top 3. */
export function LatestEventCard({
  event,
  summary,
  top,
  rostersLoading,
  playersById,
  viewer,
}: {
  event: Event;
  summary: EventSummary | undefined;
  /** The first rows of the event's standings. */
  top: StandingRow[];
  rostersLoading: boolean;
  playersById: Map<string, Player>;
  viewer: ViewerEventState | undefined;
}) {
  const stats = [
    { label: "Matches", value: summary?.matches ?? 0 },
    { label: "Players", value: rostersLoading ? "–" : (summary?.players ?? 0) },
  ];
  return (
    <div className="group relative isolate overflow-hidden rounded-3xl border border-[#00C8DC]/20 bg-[#162032]/80 transition-colors hover:border-[#00C8DC]/45">
      <CardLink event={event} />
      <EventBanner event={event} className="h-28 sm:h-40" />
      <div className="relative -mt-12 grid grid-cols-1 gap-5 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`${CHIP} border-[#00C8DC]/40 bg-[#00C8DC]/15 text-[#00C8DC]`}>
                Latest event
              </span>
              <span className={`${CHIP} border-[#687FA3]/25 text-[#9fb0cc]`}>
                {eventTypeLabel(event.event_type)}
              </span>
              <ViewerChip state={viewer} />
            </div>
            <h2 className="mt-3 pr-1 text-3xl font-black italic uppercase leading-none tracking-tighter text-white sm:text-4xl">
              {eventName(event)}
            </h2>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-[#9fb0cc]">
              <CalendarDays size={14} className="text-[#687FA3]" />
              {formatDateRange(event.start_date, event.end_date)}
            </p>
          </div>
          <div className="flex gap-3">
            {stats.map((s) => (
              <div
                key={s.label}
                className="min-w-[6.5rem] rounded-2xl border border-[#687FA3]/15 bg-[#0E1523]/60 px-4 py-3"
              >
                <div className="text-2xl font-black tabular-nums text-white">{s.value}</div>
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#687FA3]/30 px-4 py-2 text-sm font-black text-white transition-colors group-hover:border-[#00C8DC]/50">
              View event
              <ArrowRight size={15} />
            </span>
            <StandingsLink event={event} className="px-4 py-2 text-sm" />
          </div>
        </div>

        {(rostersLoading || top.length > 0) && (
          <div className="min-w-0 md:self-end">
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
              Most wins
            </div>
            <ol className="divide-y divide-[#687FA3]/10 rounded-2xl border border-[#687FA3]/15 bg-[#0E1523]/60">
              {rostersLoading
                ? [0, 1, 2].map((i) => (
                    <li key={i} className="flex h-14 items-center px-3">
                      <span className="h-4 w-40 animate-pulse rounded bg-[#22304a]" />
                    </li>
                  ))
                : top.map((row, i) => {
                    const player = playersById.get(row.playerId);
                    return (
                      <li key={row.playerId} className="flex h-14 items-center gap-3 px-3">
                        <span
                          className={`w-4 shrink-0 text-center text-sm font-black italic tabular-nums ${PODIUM_RANK[i] ?? "text-[#687FA3]"}`}
                        >
                          {i + 1}
                        </span>
                        <PlayerAvatar player={player} size="h-9 w-9" />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                          {player ? playerLabel(player) : "…"}
                        </span>
                        <span className="shrink-0 text-right text-xs tabular-nums">
                          <span className="block font-bold text-white">
                            {row.wins}–{row.losses}
                          </span>
                          <span className="block text-[#687FA3]">{Math.round(row.winPct * 100)}%</span>
                        </span>
                      </li>
                    );
                  })}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

/** Compact card for the event history. */
export function EventCard({
  event,
  status,
  summary,
  leaders,
  rostersLoading,
  playersById,
  viewer,
}: {
  event: Event;
  status: EventDisplayStatus;
  summary: EventSummary | undefined;
  /** Players tied on top of the event's standings (most wins, then win %). */
  leaders: StandingRow[] | undefined;
  rostersLoading: boolean;
  playersById: Map<string, Player>;
  viewer: ViewerEventState | undefined;
}) {
  const leader = leaders?.[0];
  const leaderPlayer = leader ? playersById.get(leader.playerId) : undefined;
  return (
    <div className="group relative isolate flex flex-col gap-3 rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-4 transition-colors hover:border-[#00C8DC]/30 hover:bg-[#162032]">
      <CardLink event={event} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
              {eventTypeLabel(event.event_type)}
            </span>
            {status !== "completed" && <StatusChip status={status} />}
            <ViewerChip state={viewer} />
          </div>
          <h3 className="mt-1 truncate pr-1 text-lg font-black italic uppercase tracking-tighter text-white">
            {eventName(event)}
          </h3>
          <p className="text-xs text-[#9fb0cc]">{formatDateRange(event.start_date, event.end_date)}</p>
        </div>
        <ArrowRight
          size={16}
          className="mt-1 shrink-0 text-[#687FA3] transition-transform group-hover:translate-x-0.5 group-hover:text-[#00C8DC]"
        />
      </div>

      <div className="flex items-center gap-4 text-xs font-semibold text-[#9fb0cc]">
        <span className="inline-flex items-center gap-1.5">
          <Swords size={13} className="text-[#687FA3]" />
          <span className="tabular-nums text-white">{summary?.matches ?? 0}</span> matches
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Users size={13} className="text-[#687FA3]" />
          <span className="tabular-nums text-white">
            {rostersLoading ? "–" : (summary?.players ?? 0)}
          </span>{" "}
          players
        </span>
        <StandingsLink event={event} className="ml-auto px-2.5 py-1 text-[11px]" />
      </div>

      {(rostersLoading || leader) && (
        <div className="flex h-10 items-center gap-2.5 border-t border-[#687FA3]/10 pt-3">
          {leader ? (
            <>
              <Crown size={14} className="shrink-0 text-amber-300" aria-label="Most wins" />
              <PlayerAvatar player={leaderPlayer} size="h-7 w-7" />
              <span className="min-w-0 truncate text-sm font-bold text-white">
                {leaderPlayer ? playerLabel(leaderPlayer) : "…"}
              </span>
              {leaders && leaders.length > 1 && (
                <span className="shrink-0 text-xs text-[#687FA3]">+{leaders.length - 1} tied</span>
              )}
              <span className="ml-auto shrink-0 text-xs font-semibold tabular-nums text-[#9fb0cc]">
                {leader.wins}–{leader.losses}
              </span>
            </>
          ) : (
            <span className="h-4 w-40 animate-pulse rounded bg-[#22304a]" />
          )}
        </div>
      )}
    </div>
  );
}

export function EventCardSkeleton({ featured = false }: { featured?: boolean }) {
  return (
    <div
      className={`animate-pulse rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 ${
        featured ? "h-72 rounded-3xl" : "h-40"
      }`}
    />
  );
}
