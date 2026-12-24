import {
  assembleMatchesWithTeamsAndSets,
  groupByMatchId,
  type MatchRow,
  type MatchTeamRow,
} from "@/lib/matchAssembly";
import { supabase } from "@/lib/supabase";
import {
  PUBLIC_PLAYER_EMBED,
  applyTeamIdentities,
  type PlayerDirectory,
} from "@/lib/playerPrivacy";
import { loadPlayerDirectory } from "@/lib/usePlayerDirectory";
import type { MatchSet, MatchWithTeams, PendingMatchReport } from "@/lib/types";

const CHUNK_SIZE = 100;

// Session cache: a match's card data rarely changes while the page is open.
// It is tied to the identity directory it was built with, so signing in or
// out (a new directory) starts it over.
const detailCache = new Map<number, MatchWithTeams>();
let cacheDirectory: PlayerDirectory | null = null;

/** Drops cached details for `ids`, or everything. */
export function forgetMatchDetails(ids?: number[]) {
  if (!ids) detailCache.clear();
  else ids.forEach((id) => detailCache.delete(id));
}

/**
 * Full card data (teams with identity applied, sets) for the given match ids,
 * returned in the same order. Already-loaded ids come from the cache.
 * No pre-match ratings: `MatchCard` doesn't show them.
 */
export async function loadMatchDetails(ids: number[]): Promise<MatchWithTeams[]> {
  const directory = await loadPlayerDirectory();
  if (directory !== cacheDirectory) {
    detailCache.clear();
    cacheDirectory = directory;
  }
  const missing = Array.from(new Set(ids.filter((id) => !detailCache.has(id))));

  if (missing.length > 0) {
    const chunks: number[][] = [];
    for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
      chunks.push(missing.slice(i, i + CHUNK_SIZE));
    }

    const results = await Promise.all(
        chunks.map(async (chunk) => {
          const [matchesRes, teamsRes, setsRes, reportsRes] = await Promise.all([
            supabase.from("matches").select("*").in("match_id", chunk),
            supabase
              .from("match_teams")
              .select(
                `*, player_1:player_1_id(${PUBLIC_PLAYER_EMBED}), player_2:player_2_id(${PUBLIC_PLAYER_EMBED})`,
              )
              .in("match_id", chunk),
            supabase
              .from("match_sets")
              .select("*")
              .in("match_id", chunk)
              .order("set_number", { ascending: true }),
            // Member-posted scores awaiting confirmation; a failure here only hides them.
            supabase
              .from("match_reports")
              .select("match_id, sets, status")
              .in("match_id", chunk)
              .in("status", ["pending", "disputed"]),
          ]);
          const error = matchesRes.error ?? teamsRes.error ?? setsRes.error;
          if (error) throw new Error(error.message || "Failed to load matches.");
          return {
            matches: (matchesRes.data ?? []) as MatchRow[],
            teams: (teamsRes.data ?? []) as MatchTeamRow[],
            sets: (setsRes.data ?? []) as MatchSet[],
            reports: (reportsRes.data ?? []) as Array<PendingMatchReport & { match_id: number }>,
          };
        }),
    );

    const assembled = assembleMatchesWithTeamsAndSets({
      matches: results.flatMap((r) => r.matches),
      teamsByMatchId: groupByMatchId(
        applyTeamIdentities(
          results.flatMap((r) => r.teams),
          directory,
        ),
      ),
      setsByMatchId: groupByMatchId(results.flatMap((r) => r.sets)),
      ratingLookup: new Map(),
    });
    const reports = new Map(results.flatMap((r) => r.reports).map((r) => [Number(r.match_id), r]));
    for (const match of assembled) {
      const report = reports.get(Number(match.match_id));
      detailCache.set(
        Number(match.match_id),
        report ? { ...match, pending_report: { sets: report.sets, status: report.status } } : match,
      );
    }
  }

  return ids.flatMap((id) => {
    const match = detailCache.get(id);
    return match ? [match] : [];
  });
}
