"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

// Lightweight "is someone signed in?" check for UI chrome (nav pill, hero CTA).
//
// Unlike `useCurrentPlayer`, this reads the session from local storage via
// `getSession()` (no network round trip) and does not look up the `players`
// row, so it resolves within a frame of hydration. The result is cached at
// module level so components mounted later (or remounted after client-side
// navigation) render the right state immediately instead of a placeholder.
//
// UI only — never use this for authorization; the server validates tokens.

type AuthUserState = { user: User | null; isLoading: boolean };

let cachedUser: User | null | undefined; // undefined = not resolved yet
let pending: Promise<User | null> | null = null;

function resolveUser(): Promise<User | null> {
  if (!pending) {
    pending = supabase.auth
      .getSession()
      .then(({ data }) => data?.session?.user ?? null)
      .catch(() => null)
      .then((user) => {
        cachedUser = user;
        return user;
      });
  }
  return pending;
}

export function useAuthUser(): AuthUserState {
  const [user, setUser] = useState<User | null | undefined>(cachedUser);

  useEffect(() => {
    let active = true;
    if (cachedUser === undefined) {
      void resolveUser().then((u) => {
        if (active) setUser(u);
      });
    }
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null;
      cachedUser = next;
      pending = Promise.resolve(next);
      if (active) setUser(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user: user ?? null, isLoading: user === undefined };
}
