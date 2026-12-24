"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { usePlayers } from "@/lib/usePlayers";
import { usePlayerCards } from "@/lib/usePlayerCards";
import { displayStatus } from "@/app/events/eventDisplay";
import type { Event, Player } from "@/lib/types";
import { adminFetch } from "./ui";
import { todayLocal } from "./matches/matchForm";

// ─── Events (every event incl. drafts, via the admin API) ───────────────────

let eventsPromise: Promise<Event[]> | null = null;
const eventListeners = new Set<() => void>();

function loadAdminEvents(): Promise<Event[]> {
  if (!eventsPromise) {
    eventsPromise = adminFetch<{ events: Event[] }>("/api/admin/events")
      .then((r) => r.events ?? [])
      .catch((err) => {
        eventsPromise = null;
        throw err;
      });
  }
  return eventsPromise;
}

/** Drop the cached events (after a create/edit) and reload mounted hooks. */
export function invalidateAdminEvents() {
  eventsPromise = null;
  eventListeners.forEach((fn) => fn());
}

export function useAdminEvents() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    eventListeners.add(bump);
    return () => {
      eventListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadAdminEvents()
      .then((rows) => {
        if (!active) return;
        setEvents(rows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load events.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);

  return { events, loading, error };
}

export function eventLabel(event: Pick<Event, "event_id" | "name">): string {
  return event.name?.trim() || `Event ${event.event_id}`;
}

/** Events a match can belong to: newest first, live ones flagged. */
export function useEventOptions() {
  const { events, loading } = useAdminEvents();
  return useMemo(() => {
    const today = todayLocal();
    const options = events
      .slice()
      .sort((a, b) => (b.start_date ?? "").localeCompare(a.start_date ?? "") || b.event_id - a.event_id)
      .map((e) => ({
        id: String(e.event_id),
        label: eventLabel(e),
        live: displayStatus(e, today) === "live",
      }));
    return { options, liveIds: options.filter((o) => o.live).map((o) => o.id), loading };
  }, [events, loading]);
}

// ─── Venues ──────────────────────────────────────────────────────────────────

let venueNamesPromise: Promise<string[]> | null = null;

/** Court-map venue names (open first). Match labels resolve to these by a DB trigger. */
export function useVenueNames() {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    if (!venueNamesPromise) {
      venueNamesPromise = (async () => {
        const { data, error } = await supabase.from("venues").select("name,status").order("name");
        if (error) throw error;
        return (data ?? [])
          .slice()
          .sort((a, b) => Number(a.status !== "Open") - Number(b.status !== "Open"))
          .map((v) => v.name as string);
      })().catch((err) => {
        venueNamesPromise = null;
        console.error("[admin] venues", err);
        return [];
      });
    }
    let active = true;
    void venueNamesPromise.then((rows) => {
      if (active) setNames(rows);
    });
    return () => {
      active = false;
    };
  }, []);
  return names;
}

// ─── Players + current ratings ───────────────────────────────────────────────

export type PlayerOption = {
  id: string;
  name: string;
  nickname: string;
  rating: number | null;
  lastPlayed: string | null;
};

export function playerLabel(p: Pick<Player, "name" | "nickname"> | null | undefined): string {
  if (!p) return "—";
  return p.nickname?.trim() || p.name?.trim() || "—";
}

/** Every player with their current (ledger) rating, most recently active first. */
export function usePlayerOptions() {
  const { players, loading: playersLoading } = usePlayers({ orderByName: true });
  const { cards, loading: cardsLoading } = usePlayerCards();

  const options = useMemo<PlayerOption[]>(() => {
    return players
      .map((p) => {
        const card = cards.get(String(p.player_id));
        return {
          id: String(p.player_id),
          name: p.name ?? "",
          nickname: p.nickname ?? "",
          rating: card?.latestRating ?? p.initial_rating ?? null,
          lastPlayed: card?.lastMatchDate ?? null,
        };
      })
      .sort(
        (a, b) =>
          (b.lastPlayed ?? "").localeCompare(a.lastPlayed ?? "") || a.name.localeCompare(b.name),
      );
  }, [players, cards]);

  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const ratingOf = useCallback((id: string) => byId.get(id)?.rating ?? null, [byId]);

  return { options, byId, ratingOf, loading: playersLoading || cardsLoading };
}
