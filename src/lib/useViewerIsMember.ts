"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchPlayerByEmail } from "@/lib/playerLookup";

// Whether the signed-in viewer is a league member (auth email linked to a
// `players` row). Used to decide if private player photos may be shown — the
// "Public profile" setting promises that only members can see them.
//
// Lightweight alternative to `useCurrentPlayer` for components rendered many
// times per page (e.g. MatchCard): the lookup is cached at module level so a
// page with 20 cards makes one request, not 20.

let cached: Promise<boolean> | null = null;

// Only real identity changes invalidate the cache. (Every new subscription also
// receives INITIAL_SESSION, which must not trigger a re-lookup per card.)
const IDENTITY_EVENTS = new Set(["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"]);
let authListenerAttached = false;

async function lookupIsMember(): Promise<boolean> {
  const { data } = await supabase.auth.getUser();
  const email = data?.user?.email ?? null;
  if (!email) return false;
  const { player } = await fetchPlayerByEmail<{ player_id: number }>({
    email,
    select: "player_id",
  });
  return !!player;
}

function getIsMember(): Promise<boolean> {
  if (!authListenerAttached) {
    authListenerAttached = true;
    supabase.auth.onAuthStateChange((event) => {
      if (IDENTITY_EVENTS.has(event)) cached = null;
    });
  }
  if (!cached) {
    cached = lookupIsMember().catch(() => false);
  }
  return cached;
}

export function useViewerIsMember(): boolean {
  const [isMember, setIsMember] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      getIsMember().then((value) => {
        if (active) setIsMember(value);
      });
    };
    refresh();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // Defer so the module-level listener clears the cache first.
      if (IDENTITY_EVENTS.has(event)) setTimeout(refresh, 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return isMember;
}
