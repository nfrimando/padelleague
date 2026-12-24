"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useEventSignup } from "@/lib/useEventSignup";
import type { EventSignupStatus } from "@/lib/eventSignupStatus";
import type { ViewerSignupInfo } from "@/components/EventSignupCta";
import type { PairPartnerView } from "@/lib/types";

export type RosterPlayer = {
  player_id: number | null;
  name: string | null;
  nickname: string | null;
  image_link: string | null;
  latest_rating: number | null;
  pair_id?: string | null;
};

export type SignupsResponse = {
  signupMode?: "individual" | "paired";
  signupListVisible: boolean;
  viewerSignup: ViewerSignupInfo | null;
  viewerIncomingInvite?: PairPartnerView | null;
  partnerStatus?: { status: EventSignupStatus; paid: boolean } | null;
  roster: RosterPlayer[];
  hidden?: boolean;
};

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * The viewer's signup state and the roster for one event, plus every signup
 * action (sign up, partner invites, withdraw). Each action refetches the real
 * state instead of patching it.
 */
export function useEventSignups(eventId: string) {
  const [data, setData] = useState<SignupsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { handleSignup, loading: submitting, error: signupError } = useEventSignup();

  const reload = useCallback(async () => {
    const res = await fetch(`/api/events/${eventId}/signups`, { headers: await authHeaders() });
    if (res.ok) setData((await res.json()) as SignupsResponse);
    setLoading(false);
  }, [eventId]);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch(`/api/events/${eventId}/signups`, { headers: await authHeaders() });
      if (!active) return;
      if (res.ok) setData((await res.json()) as SignupsResponse);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [eventId]);

  /** Signs up; on a paired event, a partner id sends an invite and none means "find me one". */
  const signUp = async (options: { partnerPlayerId?: number; lookingForPartner?: boolean } = {}) => {
    setActionError(null);
    const outcome = await handleSignup(Number(eventId), options);
    if (outcome === "registered") await reload();
    return outcome === "registered";
  };

  const call = async (path: string, method: "POST" | "DELETE") => {
    setBusy(true);
    setActionError(null);
    const headers = await authHeaders();
    if (!headers.Authorization) {
      setActionError("Not authenticated.");
      setBusy(false);
      return;
    }
    const res = await fetch(path, { method, headers });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Something went wrong. Please try again.");
    } else {
      await reload();
    }
    setBusy(false);
  };

  const base = `/api/events/${eventId}`;
  return {
    data,
    loading,
    busy: busy || submitting,
    error: actionError ?? signupError,
    clearError: () => setActionError(null),
    signUp,
    acceptInvite: (pairId: string) => void call(`${base}/pairs/${pairId}/accept`, "POST"),
    declineInvite: (pairId: string) => void call(`${base}/pairs/${pairId}/decline`, "POST"),
    cancelPair: (pairId: string) => void call(`${base}/pairs/${pairId}`, "DELETE"),
    withdraw: () => void call(`${base}/signups/me/cancel`, "POST"),
  };
}
