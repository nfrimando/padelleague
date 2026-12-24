"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useEventSignup } from "@/lib/useEventSignup";
import { displayStatus } from "@/app/events/eventDisplay";
import type { MySignupDetail } from "@/lib/eventSignupStatus";
import type { Event } from "@/lib/types";
import type { PartnerInvite } from "./PartnerInvitePrompt";

export type OpenEvent = {
  event_id: number;
  name: string | null;
  start_date: string | null;
  end_date: string | null;
  signup_mode: "individual" | "paired" | null;
};

export type RatingRequest = { id: number; kind: "applicant" | "recalibration"; nickname: string | null };

export type DashboardTodos = {
  invites: PartnerInvite[];
  /** Live signups to events that haven't finished. */
  signups: MySignupDetail[];
  /** Published events with registration open that the player hasn't joined. */
  openEvents: OpenEvent[];
  ratingRequests: RatingRequest[];
  loading: boolean;
  busyInviteId: string | null;
  registering: boolean;
  respondToInvite: (invite: PartnerInvite, action: "accept" | "decline") => Promise<void>;
  register: (eventId: number) => Promise<void>;
};

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function authHeaders(): Promise<Record<string, string> | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

async function getJson<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  const res = await fetch(url, { headers });
  return res.ok ? ((await res.json()) as T) : null;
}

/** Everything the member may need to act on: invites, signups, open events, rating requests. */
export function useDashboardTodos(playerId: string | null): DashboardTodos {
  const [data, setData] = useState<Omit<DashboardTodos, "loading" | "busyInviteId" | "registering" | "respondToInvite" | "register">>({
    invites: [],
    signups: [],
    openEvents: [],
    ratingRequests: [],
  });
  const [loading, setLoading] = useState(true);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const { handleSignup, loading: registering } = useEventSignup();

  const fetchAll = useCallback(async () => {
    const headers = await authHeaders();
    if (!headers) return null;
    const [invites, mine, assessments, open] = await Promise.all([
      getJson<{ invites?: PartnerInvite[] }>("/api/events/invites", headers),
      getJson<{ signups?: MySignupDetail[] }>("/api/events/my-signups?detail=1", headers),
      getJson<{ open?: RatingRequest[] }>("/api/assessments", headers),
      supabase
        .from("events")
        .select("event_id, name, start_date, end_date, signup_mode")
        .eq("registration_status", "open")
        .eq("visibility", "published")
        .is("deleted_at", null)
        .order("start_date", { ascending: true }),
    ]);
    const today = localToday();
    const allSignups = mine?.signups ?? [];
    const signups = allSignups.filter(
      (s) => displayStatus({ status: s.event.status as Event["status"], start_date: s.event.start_date, end_date: s.event.end_date }, today) !== "completed",
    );
    const joined = new Set(allSignups.map((s) => s.event_id));
    const invited = new Set((invites?.invites ?? []).map((i) => i.event_id));
    const openEvents = ((open.data ?? []) as OpenEvent[]).filter(
      (e) => !joined.has(e.event_id) && !invited.has(e.event_id),
    );
    return {
      invites: invites?.invites ?? [],
      signups,
      openEvents,
      ratingRequests: assessments?.open ?? [],
    };
  }, []);

  const reload = useCallback(async () => {
    const next = await fetchAll();
    if (next) setData(next);
    setLoading(false);
  }, [fetchAll]);

  useEffect(() => {
    if (!playerId) return;
    let active = true;
    void fetchAll().then((next) => {
      if (!active) return;
      if (next) setData(next);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [playerId, fetchAll]);

  const respondToInvite = useCallback(
    async (invite: PartnerInvite, action: "accept" | "decline") => {
      setBusyInviteId(invite.pair_id);
      const headers = await authHeaders();
      if (headers) {
        const res = await fetch(`/api/events/${invite.event_id}/pairs/${invite.pair_id}/${action}`, {
          method: "POST",
          headers,
        });
        if (!res.ok) console.error(`Failed to ${action} partner invite`, await res.text());
      }
      setBusyInviteId(null);
      await reload();
    },
    [reload],
  );

  const register = useCallback(
    async (eventId: number) => {
      const outcome = await handleSignup(eventId);
      if (outcome === "registered") await reload();
    },
    [handleSignup, reload],
  );

  return { ...data, loading, busyInviteId, registering, respondToInvite, register };
}
