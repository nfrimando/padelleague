"use client";

import { useEffect, useState } from "react";
import { invalidateMatchCaches } from "@/lib/useMatchIndex";
import { invalidatePlayerCards } from "@/lib/usePlayerCards";

/**
 * Client side of member-made matches: the API calls (authenticated like admin calls) and a change
 * signal so the dashboard's to-dos reload after an add, post, confirm, dispute or cancel.
 */
export { adminFetch as memberFetch, errorMessage } from "@/components/admin/ui";

const EVENT = "member-matches-changed";

/** Call after any member match write: refreshes match lists, cards and the to-dos. */
export function memberMatchesChanged({ rated = false }: { rated?: boolean } = {}) {
  invalidateMatchCaches();
  if (rated) invalidatePlayerCards();
  window.dispatchEvent(new Event(EVENT));
}

/** A counter that bumps whenever member matches change, for effects to reload on. */
export function useMemberMatchesVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(EVENT, bump);
    return () => window.removeEventListener(EVENT, bump);
  }, []);
  return version;
}

/** A pending match as GET /api/matches returns it. */
export type MyOpenMatch = {
  matchId: number;
  dateLocal: string | null;
  timeLocal: string | null;
  venue: string | null;
  type: string | null;
  eventId: number | null;
  team1: [number | null, number | null];
  team2: [number | null, number | null];
  myTeam: 1 | 2;
  createdByMe: boolean;
  report: {
    sets: Array<{ team1Games: number; team2Games: number }>;
    reportedTeam: 1 | 2;
    status: "pending" | "disputed";
    note: string | null;
    byMe: boolean;
  } | null;
};
