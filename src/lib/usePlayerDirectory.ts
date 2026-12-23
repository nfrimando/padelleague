"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  EMPTY_DIRECTORY,
  applyPlayerIdentity,
  type PlayerDirectory,
  type PlayerIdentity,
} from "@/lib/playerPrivacy";

// See the privacy rule in src/lib/playerPrivacy.ts.

// ─── Directory cache (one request per session) ────────────────────────────────

let cached: Promise<PlayerDirectory> | null = null;
let authListenerAttached = false;
const IDENTITY_EVENTS = new Set(["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"]);
const listeners = new Set<() => void>();

async function fetchDirectory(): Promise<PlayerDirectory> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) return EMPTY_DIRECTORY;
  const { data, error } = await supabase.rpc("get_player_directory");
  if (error || !Array.isArray(data)) return EMPTY_DIRECTORY;
  const map: PlayerDirectory = new Map();
  for (const row of data as PlayerIdentity[]) {
    map.set(String(row.player_id), row);
  }
  return map;
}

/**
 * Members get every player's identity; everyone else an empty map. Cached at
 * module level and refreshed when the signed-in user changes.
 */
export function loadPlayerDirectory(): Promise<PlayerDirectory> {
  if (!authListenerAttached) {
    authListenerAttached = true;
    supabase.auth.onAuthStateChange((event) => {
      if (!IDENTITY_EVENTS.has(event)) return;
      cached = null;
      // Defer so listeners re-load after the cache is cleared.
      setTimeout(() => listeners.forEach((fn) => fn()), 0);
    });
  }
  if (!cached) {
    cached = fetchDirectory().catch(() => EMPTY_DIRECTORY);
  }
  return cached;
}

/** Runs `fn` whenever the viewer's identity changes (sign in/out). */
export function onPlayerDirectoryChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function usePlayerDirectory(): {
  directory: PlayerDirectory;
  isMember: boolean;
  loading: boolean;
} {
  const [directory, setDirectory] = useState<PlayerDirectory>(EMPTY_DIRECTORY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      loadPlayerDirectory().then((dir) => {
        if (!active) return;
        setDirectory(dir);
        setLoading(false);
      });
    };
    refresh();
    const unsubscribe = onPlayerDirectoryChange(refresh);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return { directory, isMember: directory.size > 0, loading };
}


/** Loads the directory and applies identity to each player row. */
export async function withPlayerIdentities<
  T extends {
    player_id?: number | string | null;
    name?: string | null;
    nickname?: string | null;
    image_link?: string | null;
  },
>(rows: T[] | null | undefined): Promise<(T & { name: string })[]> {
  const directory = await loadPlayerDirectory();
  return (rows ?? []).map((row) => applyPlayerIdentity(row, directory));
}
