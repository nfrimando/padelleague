"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { buildClubIndex, type ClubIndex, type ClubLeagueRow, type ClubVenueRow } from "./passport";

export type { ClubIndex };

const EMPTY: ClubIndex = { names: new Map(), clubOf: new Map(), leagueClubs: 0 };

let cached: Promise<ClubIndex> | null = null;

function loadClubIndex(): Promise<ClubIndex> {
  if (!cached) {
    cached = (async () => {
      const [v, l] = await Promise.all([
        supabase.from("venues").select("venue_id,name,parent_venue_id").range(0, 4999),
        supabase.rpc("get_venue_league_stats"),
      ]);
      if (v.error) throw v.error;
      return buildClubIndex((v.data ?? []) as ClubVenueRow[], l.error ? [] : ((l.data ?? []) as ClubLeagueRow[]));
    })().catch((err) => {
      cached = null;
      console.error("[useClubIndex]", err);
      return EMPTY;
    });
  }
  return cached;
}

/** Club names, the site → club map and the league club count, cached per session (for the courts passport off /courts). */
export function useClubIndex(): ClubIndex & { loading: boolean } {
  const [state, setState] = useState<ClubIndex & { loading: boolean }>({ ...EMPTY, loading: true });
  useEffect(() => {
    let active = true;
    void loadClubIndex().then((index) => {
      if (active) setState({ ...index, loading: false });
    });
    return () => {
      active = false;
    };
  }, []);
  return state;
}
