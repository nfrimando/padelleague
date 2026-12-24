"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import MatchCard from "@/components/MatchCard";
import { MatchCardSkeleton } from "@/app/matches/MatchFeed";
import { PlayerAvatar, playerLabel } from "@/app/events/PlayerFaces";
import { formatExactDate } from "@/lib/courts/dates";
import { usePlayerVenueRecords } from "@/lib/courts/usePlayerVenueRecords";
import type { VenueLeague as VenueLeagueStats, VenueLeaguePlayer } from "@/lib/courts/types";
import { compareMatchesDesc } from "@/lib/matchIndex";
import { useEventMap } from "@/lib/useEventMap";
import { useMatchDetails, useMatchIndex } from "@/lib/useMatchIndex";
import { usePlayers } from "@/lib/usePlayers";
import type { Player } from "@/lib/types";

const TOP = 5;
const LATEST = 3;
const sectionTitle = "text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]";

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-xl bg-[#0E1523]/60 px-3 py-2.5">
      <div className="text-xl font-black tabular-nums text-white sm:text-2xl">{value}</div>
      <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3]">{label}</div>
    </div>
  );
}

/** League history at one venue: stats, best records, the viewer's record and the latest matches. */
export default function VenueLeague({
  venueId,
  siteIds,
  league,
  players,
}: {
  venueId: string;
  /** Every venue id of the club: itself and its sites (matches are linked per site). */
  siteIds: string[];
  league: VenueLeagueStats | null;
  players: VenueLeaguePlayer[];
}) {
  if (!league || league.matches === 0) {
    return (
      <section className="rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] p-5">
        <h2 className={sectionTitle}>League at this club</h2>
        <p className="mt-2 text-sm text-[#8A9BBA]">
          The league hasn&apos;t played here yet.{" "}
          <Link href="/events" className="font-bold text-[#00C8DC] hover:text-white">See upcoming events</Link>.
        </p>
      </section>
    );
  }
  return <LeagueDetail venueId={venueId} siteIds={siteIds} league={league} players={players} />;
}

function LeagueDetail({
  venueId,
  siteIds,
  league,
  players,
}: {
  venueId: string;
  siteIds: string[];
  league: VenueLeagueStats;
  players: VenueLeaguePlayer[];
}) {
  const [showAll, setShowAll] = useState(false);
  const { players: directory, loading: playersLoading } = usePlayers();
  const playersById = useMemo(
    () => new Map<string, Player>(directory.map((p) => [String(p.player_id), p])),
    [directory],
  );
  const siteKey = siteIds.join(",");
  const clubOf = useMemo(() => new Map(siteKey.split(",").map((id) => [id, venueId])), [siteKey, venueId]);
  const { records, playerId } = usePlayerVenueRecords(clubOf);
  const mine = playerId ? records.find((r) => r.venueId === venueId) ?? null : null;

  const { matches: index } = useMatchIndex();
  const latestIds = useMemo(
    () =>
      index
        .filter((m) => m.venue_id !== null && clubOf.has(m.venue_id) && m.status === "completed")
        .sort(compareMatchesDesc)
        .slice(0, LATEST)
        .map((m) => m.match_id),
    [index, clubOf],
  );
  const { matches: latest, loading: latestLoading } = useMatchDetails(latestIds);
  const { eventMap } = useEventMap();

  const first = formatExactDate(league.firstMatch);
  const last = formatExactDate(league.lastMatch);
  // Best records: at least 3 matches and a win here, so one lucky win doesn't top the list.
  const ranked = players.filter((p) => p.matches >= 3 && p.wins > 0);
  const visible = showAll ? ranked : ranked.slice(0, TOP);

  return (
    <>
      <section className="rounded-2xl border border-[#00C8DC]/20 bg-[linear-gradient(160deg,rgba(0,200,220,0.08),rgba(18,27,44,1)_45%)] p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={`${sectionTitle} flex items-center gap-2 !text-[#00C8DC]`}>
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> League at this club
          </h2>
          {first && last && (
            <span className="text-xs text-[#687FA3]">
              {first === last ? first : `${first} – ${last}`}
            </span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat value={league.matches} label="Matches" />
          <Stat value={league.players} label="Players" />
          <Stat value={league.games.toLocaleString()} label="Games" />
          <Stat value={league.bagels} label="Bagels (6-0)" />
        </div>

        {mine && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#00C8DC]/35 bg-[#0E1523]/60 px-3 py-2.5 text-sm">
            <span className="font-bold text-white">Your record here</span>
            <span className="tabular-nums text-[#C8D3E6]">
              {mine.matches} played · <b className="text-[#00C8DC]">{mine.wins}–{mine.losses}</b>
              {mine.wins + mine.losses > 0 && ` · ${Math.round((mine.wins / (mine.wins + mine.losses)) * 100)}%`}
            </span>
          </div>
        )}
      </section>

      {ranked.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className={sectionTitle}>Kings of this court</h2>
            <span className="text-[11px] text-[#687FA3]/70">Most wins, 3+ matches here</span>
          </div>
          <ol className="overflow-hidden rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60">
            {visible.map((row, i) => {
              const p = playersById.get(row.playerId);
              const decided = row.wins + row.losses;
              return (
                <li key={row.playerId}>
                  <Link
                    href={`/players/${row.playerId}`}
                    className={`grid grid-cols-[1.75rem_1fr_auto] items-center gap-3 border-b border-[#687FA3]/5 px-3 py-2 text-sm transition-colors last:border-b-0 hover:bg-[#22304a]/40 sm:px-4 ${
                      row.playerId === playerId ? "bg-[#00C8DC]/5" : ""
                    }`}
                  >
                    <span className={`font-black italic tabular-nums ${i < 3 ? "text-[#00C8DC]" : "text-[#687FA3]"}`}>{i + 1}</span>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar player={p} />
                      <span className={`truncate font-bold text-white ${playersLoading && !p ? "animate-pulse text-[#687FA3]" : ""}`}>
                        {p ? playerLabel(p) : "Player"}
                      </span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="font-bold text-white">{row.wins}–{row.losses}</span>
                      <span className="ml-2 text-xs text-[#687FA3]">
                        {decided > 0 ? `${Math.round((row.wins / decided) * 100)}%` : "—"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          {ranked.length > TOP && (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              className="text-xs font-bold text-[#00C8DC] transition-colors hover:text-white"
            >
              {showAll ? "Show top 5" : `Show all ${ranked.length}`}
            </button>
          )}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={sectionTitle}>Latest matches here</h2>
          <Link
            href={`/matches?venue=${siteKey}&view=feed`}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#00C8DC] transition-colors hover:text-white"
          >
            All matches <ArrowRight size={13} />
          </Link>
        </div>
        <div className="space-y-3">
          {latestLoading || latestIds.length === 0
            ? Array.from({ length: LATEST }, (_, i) => <MatchCardSkeleton key={i} />)
            : latest.map((m) => (
                <MatchCard key={m.match_id} match={m} seasonLabel={m.event_id != null ? eventMap[m.event_id] : undefined} />
              ))}
        </div>
      </section>
    </>
  );
}
