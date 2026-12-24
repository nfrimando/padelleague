"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { replaceParams } from "@/lib/urlParams";
import { displayStatus, eventTypeLabel, formatDateRange, STATUS_LABEL } from "@/app/events/eventDisplay";
import type { Event } from "@/lib/types";
import { Button, Chip, Notice, SectionTitle } from "../ui";
import { eventLabel, useAdminEvents } from "../useAdminLookups";
import { todayLocal } from "../matches/matchForm";
import { EventSheet } from "./EventSheet";

/**
 * Admin › Events: drafts, live and upcoming events first, then the archive. A row opens the event
 * (details, publish, registration and roster); "New event" asks for a name and a date.
 */
export function EventsTab() {
  const searchParams = useSearchParams();
  const open = searchParams.get("event");
  const setOpen = (id: string | null) => replaceParams(searchParams, { event: id });

  const { events, loading, error } = useAdminEvents();
  const [flash, setFlash] = useState<string | null>(null);
  const today = todayLocal();

  const { current, past } = useMemo(() => {
    const byStartDesc = (a: Event, b: Event) =>
      (b.start_date ?? "").localeCompare(a.start_date ?? "") || b.event_id - a.event_id;
    const sorted = events.slice().sort(byStartDesc);
    return {
      current: sorted.filter((e) => e.visibility === "draft" || displayStatus(e, today) !== "completed"),
      past: sorted.filter((e) => e.visibility !== "draft" && displayStatus(e, today) === "completed"),
    };
  }, [events, today]);

  const selected = open && open !== "new" ? events.find((e) => String(e.event_id) === open) ?? null : null;

  const row = (e: Event) => {
    const status = displayStatus(e, today);
    return (
      <li key={e.event_id}>
        <button
          type="button"
          onClick={() => setOpen(String(e.event_id))}
          className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-slate-800/40 focus-visible:bg-slate-800/40 focus-visible:outline-none sm:px-4"
        >
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-white">{eventLabel(e)}</div>
            <div className="truncate text-[11px] text-slate-500">
              {eventTypeLabel(e.event_type)} · {formatDateRange(e.start_date, e.end_date)}
            </div>
          </div>
          <span className="flex shrink-0 flex-wrap justify-end gap-1">
            {e.visibility === "draft" && <Chip tone="amber">draft</Chip>}
            {status === "live" && <Chip tone="cyan">{STATUS_LABEL.live}</Chip>}
            {status === "upcoming" && e.visibility !== "draft" && (
              <Chip tone="sky">{e.registration_status === "open" ? "signups open" : STATUS_LABEL.upcoming}</Chip>
            )}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Events</h2>
          <p className="text-xs text-slate-400">{loading ? "Loading…" : `${current.length} current · ${past.length} past`}</p>
        </div>
        <Button variant="primary" onClick={() => setOpen("new")}>
          <Plus className="h-4 w-4" /> New event
        </Button>
      </div>

      {flash && <Notice tone="success">{flash}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <section className="space-y-2">
        <SectionTitle count={current.length}>Drafts, live and upcoming</SectionTitle>
        {current.length === 0 && !loading ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-500">
            Nothing coming up. Create the next event.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800">{current.map(row)}</ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-2">
          <SectionTitle count={past.length}>Past</SectionTitle>
          <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800">{past.map(row)}</ul>
        </section>
      )}

      {(open === "new" || selected) && (
        <EventSheet
          key={open ?? "none"}
          event={selected}
          onClose={() => setOpen(null)}
          onCreated={(id, message) => {
            setFlash(message);
            setOpen(String(id));
          }}
          onDone={(message) => {
            setFlash(message);
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}
