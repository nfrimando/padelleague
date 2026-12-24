"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { forgetMatchDetails, loadMatchDetails } from "@/lib/matchDetails";
import { onPlayerDirectoryChange } from "@/lib/usePlayerDirectory";
import {
  INDEX_MATCH_COLUMNS,
  buildPlayerMatchIndex,
  type IndexedMatch,
  type PlayerMatchIndex,
  type TeamEntry,
} from "@/lib/matchIndex";
import type { MatchWithTeams } from "@/lib/types";

// PostgREST returns at most 1000 rows per request.
const PAGE = 1000;

/** Head count, then every page in parallel. Ordered by `orderColumn`. */
async function fetchAllRows<T>(
  table: string,
  columns: string,
  orderColumn: string,
  excludeAssigned: boolean,
): Promise<T[]> {
  const base = () => {
    const q = supabase.from(table).select(columns);
    return excludeAssigned ? q.neq("status", "assigned") : q;
  };
  const head = excludeAssigned
    ? await supabase.from(table).select(orderColumn, { count: "exact", head: true }).neq("status", "assigned")
    : await supabase.from(table).select(orderColumn, { count: "exact", head: true });
  if (head.error) throw new Error(head.error.message || `Failed to load ${table}.`);
  const total = head.count ?? 0;

  const pages = await Promise.all(
    Array.from({ length: Math.ceil(total / PAGE) }, (_, i) =>
      base()
        .order(orderColumn, { ascending: true })
        .range(i * PAGE, (i + 1) * PAGE - 1),
    ),
  );
  const rows: T[] = [];
  for (const page of pages) {
    if (page.error) throw new Error(page.error.message || `Failed to load ${table}.`);
    rows.push(...((page.data ?? []) as T[]));
  }
  return rows;
}

// ─── Match index (one fetch per session) ─────────────────────────────────────

let indexPromise: Promise<IndexedMatch[]> | null = null;

function loadMatchIndex(): Promise<IndexedMatch[]> {
  if (!indexPromise) {
    indexPromise = fetchAllRows<IndexedMatch>("matches", INDEX_MATCH_COLUMNS, "match_id", true)
      .then((rows) =>
        rows.map((r) => ({
          ...r,
          match_id: Number(r.match_id),
          event_id: r.event_id === null ? null : Number(r.event_id),
        })),
      )
      .catch((err) => {
        indexPromise = null; // allow a retry on the next mount
        throw err;
      });
  }
  return indexPromise;
}

/**
 * Every match (except `assigned`) as a light row: the base for filtering,
 * grouping and counting on /matches. ~920 rows; cached for the session.
 */
const indexListeners = new Set<() => void>();

/**
 * Drops the cached match indexes and match details (all of them, or just `ids`) and tells mounted
 * `useMatchIndex` hooks to reload. Call after an admin write to matches.
 */
export function invalidateMatchCaches(ids?: number[]) {
  indexPromise = null;
  playerIndexPromise = null;
  forgetMatchDetails(ids);
  indexListeners.forEach((fn) => fn());
}

export function useMatchIndex() {
  const [matches, setMatches] = useState<IndexedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    indexListeners.add(bump);
    return () => {
      indexListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadMatchIndex()
      .then((rows) => {
        if (active) setMatches(rows);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load matches.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);

  return { matches, loading, error };
}

// ─── Player index (lazy) ─────────────────────────────────────────────────────

let playerIndexPromise: Promise<PlayerMatchIndex> | null = null;

function loadPlayerMatchIndex(): Promise<PlayerMatchIndex> {
  if (!playerIndexPromise) {
    playerIndexPromise = fetchAllRows<TeamEntry & { uuid: string }>(
      "match_teams",
      "uuid, match_id, team_number, player_1_id, player_2_id",
      "uuid",
      false,
    )
      .then(buildPlayerMatchIndex)
      .catch((err) => {
        playerIndexPromise = null;
        throw err;
      });
  }
  return playerIndexPromise;
}

/** Which matches each player played (and on which team). Loads when enabled. */
export function usePlayerMatchIndex(enabled: boolean) {
  const [index, setIndex] = useState<PlayerMatchIndex | null>(null);

  useEffect(() => {
    if (!enabled || index) return;
    let active = true;
    loadPlayerMatchIndex()
      .then((value) => {
        if (active) setIndex(value);
      })
      .catch((err) => console.error("[matches] player index", err));
    return () => {
      active = false;
    };
  }, [enabled, index]);

  return { playerIndex: index, loading: enabled && !index };
}

// ─── Details ─────────────────────────────────────────────────────────────────

/**
 * Card data for `ids` (in order). Keeps the previous result while the next
 * loads, so lists don't unmount; reloads when the viewer signs in or out.
 */
export function useMatchDetails(ids: number[]) {
  const key = ids.join(",");
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [identityVersion, setIdentityVersion] = useState(0);

  useEffect(() => {
    const bump = () => setIdentityVersion((v) => v + 1);
    const off = onPlayerDirectoryChange(bump);
    indexListeners.add(bump); // invalidateMatchCaches
    return () => {
      off();
      indexListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const list = key ? key.split(",").map(Number) : [];
    loadMatchDetails(list)
      .then((rows) => {
        if (!active) return;
        setMatches(rows);
        setLoadedKey(key);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load matches.");
        setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [key, identityVersion]);

  return { matches, loading: loadedKey !== key, error };
}
