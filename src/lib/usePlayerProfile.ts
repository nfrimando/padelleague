"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  PUBLIC_PLAYER_COLUMNS,
  PUBLIC_PLAYER_EMBED,
  applyPlayerIdentity,
  applyTeamIdentities,
} from "@/lib/playerPrivacy";
import { loadPlayerDirectory } from "@/lib/usePlayerDirectory";
import {
  assembleMatchesWithTeamsAndSets,
  groupByMatchId,
  type MatchRow,
  type MatchTeamRow,
} from "@/lib/matchAssembly";
import {
  RATING_EVENTS_SELECT,
  mapRatingEventRow,
  type RatingEventRow,
} from "@/lib/usePlayerRatingEvents";
import type {
  MatchSet,
  MatchWithTeams,
  Player,
  PlayerRatingEvent,
} from "@/lib/types";

export type PlayerProfileData = {
  /** Identity applied: real name/photo/contact for members, nickname otherwise. */
  player: Player | null;
  /** Every match the player is in (any status), newest first, with teams + sets. */
  matches: MatchWithTeams[];
  /** Ledger events, oldest → newest (source of truth for rating progression). */
  ratingEvents: PlayerRatingEvent[];
  latestRating: number | null;
  loading: boolean;
  notFound: boolean;
};

const EMPTY: Omit<PlayerProfileData, "loading"> = {
  player: null,
  matches: [],
  ratingEvents: [],
  latestRating: null,
  notFound: false,
};

/** Everything the /players/[id] profile needs, in 2 rounds of parallel queries. */
export function usePlayerProfile(playerId: string | null): PlayerProfileData {
  const [state, setState] = useState<PlayerProfileData>({
    ...EMPTY,
    loading: true,
  });

  useEffect(() => {
    if (!playerId) return;
    let cancelled = false;

    async function load() {
      // Reset so navigating between players never shows the previous one.
      setState({ ...EMPTY, loading: true });

      const [playerResult, teamsResult, eventsResult, directory] =
        await Promise.all([
          supabase
            .from("players")
            .select(PUBLIC_PLAYER_COLUMNS)
            .eq("player_id", playerId)
            .maybeSingle(),
          supabase
            .from("match_teams")
            .select("match_id")
            .or(`player_1_id.eq.${playerId},player_2_id.eq.${playerId}`),
          supabase
            .from("player_rating_events")
            .select(RATING_EVENTS_SELECT)
            .eq("player_id", playerId)
            .order("occurred_at", { ascending: true, nullsFirst: true })
            .order("created_at", { ascending: true }),
          loadPlayerDirectory(),
        ]);
      if (cancelled) return;

      const rawPlayer = playerResult.data as unknown as Player | null;
      if (!rawPlayer) {
        setState({ ...EMPTY, notFound: true, loading: false });
        return;
      }
      const player = applyPlayerIdentity(rawPlayer, directory);

      const ratingEvents = ((eventsResult.data ?? []) as RatingEventRow[])
        .map(mapRatingEventRow)
        .filter((e) => Number.isFinite(e.ratingAfter));
      const latestRating =
        ratingEvents.length > 0
          ? ratingEvents[ratingEvents.length - 1].ratingAfter
          : null;

      const matchIds = Array.from(
        new Set(
          ((teamsResult.data ?? []) as { match_id: number }[]).map(
            (t) => t.match_id,
          ),
        ),
      );

      let matches: MatchWithTeams[] = [];
      if (matchIds.length > 0) {
        const [matchesResult, allTeamsResult, setsResult] = await Promise.all([
          supabase
            .from("matches")
            .select("*")
            .in("match_id", matchIds)
            .order("date_local", { ascending: false, nullsFirst: false })
            .order("time_local", { ascending: false })
            .order("match_id", { ascending: false }),
          supabase
            .from("match_teams")
            .select(
              `match_id, uuid, team_number, sets_won, player_1:player_1_id(${PUBLIC_PLAYER_EMBED}), player_2:player_2_id(${PUBLIC_PLAYER_EMBED})`,
            )
            .in("match_id", matchIds),
          supabase
            .from("match_sets")
            .select("match_id, set_number, team_1_games, team_2_games")
            .in("match_id", matchIds)
            .order("set_number", { ascending: true }),
        ]);
        if (cancelled) return;

        matches = assembleMatchesWithTeamsAndSets({
          matches: (matchesResult.data ?? []) as MatchRow[],
          teamsByMatchId: groupByMatchId(
            applyTeamIdentities(
              (allTeamsResult.data ?? []) as unknown as MatchTeamRow[],
              directory,
            ),
          ),
          setsByMatchId: groupByMatchId((setsResult.data ?? []) as MatchSet[]),
          ratingLookup: new Map(),
        });
      }

      if (cancelled) return;
      setState({
        player,
        matches,
        ratingEvents,
        latestRating,
        loading: false,
        notFound: false,
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [playerId]);

  return state;
}
