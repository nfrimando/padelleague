"use client";

import Link from "next/link";
import { ArrowLeft, CalendarDays, ExternalLink, Gauge, Settings2, Trophy } from "lucide-react";
import type { Event } from "@/lib/types";
import { isEventRated } from "@/lib/eventRatedStatus";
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
} from "../eventDisplay";
import { EventBanner } from "../EventCards";

const CHIP =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider";

/** Back link, banner, chips, name and the key facts. */
export default function EventHero({
  event,
  status,
  isAdmin,
}: {
  event: Event;
  status: EventDisplayStatus;
  isAdmin: boolean;
}) {
  const rated = isEventRated(event);
  const range = ratingRangeLabel(event);
  const isDraft = event.visibility === "draft";
  const upcomingish = status !== "completed";
  const standings = standingsHref(event);

  const facts: { label: string; value: string }[] = [
    ...(upcomingish && event.signup_deadline
      ? [{ label: "Signups close", value: formatDate(event.signup_deadline)! }]
      : []),
    ...(upcomingish || event.requires_payment ? [{ label: "Entry", value: feeLabel(event) }] : []),
    ...(event.format ? [{ label: "Format", value: event.format }] : []),
    ...(upcomingish && event.player_limit
      ? [{ label: "Player pool", value: `${event.player_limit} players` }]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex h-11 items-center justify-between gap-3">
        <Link
          href="/events"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#687FA3] transition-colors hover:text-white"
        >
          <ArrowLeft size={15} />
          Events
        </Link>
        {isAdmin && (
          <Link
            href={`/admin?tab=events&event=${event.event_id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#687FA3]/20 px-3 py-1.5 text-xs font-bold text-[#9fb0cc] transition-colors hover:border-[#00C8DC]/40 hover:text-white"
          >
            <Settings2 size={13} />
            Manage in admin
          </Link>
        )}
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#687FA3]/10 bg-[#162032]/60">
        <EventBanner event={event} className="h-32 sm:h-48" />
        <div className="relative -mt-12 space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`${CHIP} ${STATUS_CHIP[status]}`}>
              {status === "live" && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#00C8DC] motion-safe:animate-pulse" />
              )}
              {STATUS_LABEL[status]}
            </span>
            {isDraft && (
              <span className={`${CHIP} border-amber-400/30 bg-amber-400/10 text-amber-300`}>
                Draft · admins only
              </span>
            )}
            {event.registration_status === "open" && (
              <span className={`${CHIP} border-emerald-400/30 bg-emerald-400/10 text-emerald-300`}>
                Signups open
              </span>
            )}
            {event.signup_mode === "paired" && (
              <span className={`${CHIP} border-[#687FA3]/25 text-[#9fb0cc]`}>Pairs</span>
            )}
            <span
              className={`${CHIP} ${
                rated
                  ? "border-[#687FA3]/25 text-[#9fb0cc]"
                  : "border-amber-400/30 bg-amber-400/10 text-amber-300"
              }`}
            >
              <Gauge size={11} />
              {rated ? "Rated" : "Unrated"}
            </span>
            {range && (
              <span className={`${CHIP} border-[#687FA3]/25 text-[#9fb0cc]`}>{range}</span>
            )}
          </div>

          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
              {eventTypeLabel(event.event_type)}
            </div>
            <h1 className="mt-1 pr-1 text-3xl font-black italic uppercase leading-none tracking-tighter text-white sm:text-4xl">
              {eventName(event)}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-[#9fb0cc]">
              <CalendarDays size={14} className="text-[#687FA3]" />
              {formatDateRange(event.start_date, event.end_date)}
            </p>
          </div>

          {facts.length > 0 && (
            <dl className="flex flex-wrap gap-2">
              {facts.map((f) => (
                <div
                  key={f.label}
                  className="min-w-[8rem] flex-1 rounded-xl border border-[#687FA3]/10 bg-[#0E1523]/70 px-3 py-2.5 sm:flex-none"
                >
                  <dt className="text-[10px] font-black uppercase tracking-[0.15em] text-[#687FA3]">
                    {f.label}
                  </dt>
                  <dd className="mt-0.5 truncate text-sm font-semibold text-white">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {standings && (
            <a
              href={standings}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-2 rounded-full border border-[#00C8DC]/40 bg-[#00C8DC]/10 px-4 py-2 text-sm font-black text-white transition-colors hover:border-[#00C8DC]/70 hover:bg-[#00C8DC]/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
            >
              <Trophy size={15} className="text-[#00C8DC]" />
              Standings &amp; awards
              <ExternalLink size={13} className="text-[#687FA3]" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
