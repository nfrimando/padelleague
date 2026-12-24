"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { MembershipStatus } from "@/app/api/membership/me/route";

export type { MembershipStatus };

/** Bearer header for the signed-in session, or {} when signed out. */
export async function authHeader(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

async function fetchStatus(): Promise<MembershipStatus | null> {
  try {
    const res = await fetch("/api/membership/me", { headers: await authHeader() });
    return res.ok ? ((await res.json()) as MembershipStatus) : null;
  } catch {
    return null;
  }
}

/**
 * Where the signed-in account stands with the league (linked player, latest claim, an
 * application in review), from `GET /api/membership/me`. `status` is null when signed out.
 */
export function useMembershipStatus(user: User | null) {
  const email = user?.email ?? null;
  const [loaded, setLoaded] = useState<{ email: string; status: MembershipStatus | null } | null>(null);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    void fetchStatus().then((status) => {
      if (!cancelled) setLoaded({ email, status });
    });
    return () => {
      cancelled = true;
    };
  }, [email]);

  const reload = useCallback(async () => {
    if (!email) return;
    setLoaded({ email, status: await fetchStatus() });
  }, [email]);

  const current = email && loaded?.email === email ? loaded : null;
  return {
    status: current?.status ?? null,
    loading: Boolean(email) && !current,
    reload,
  };
}
