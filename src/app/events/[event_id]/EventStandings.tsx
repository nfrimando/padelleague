"use client";

import { useState } from "react";
import Link from "next/link";
import type { StandingRow } from "@/lib/eventStats";
import type { Player } from "@/lib/types";
import { PlayerAvatar, playerLabel } from "../PlayerFaces";

const TOP = 10;

/** W–L per player in this event (decided matches only). */
export default function EventStandings({
  rows,
  loading,
  playersById,
}: {
  rows: StandingRow[];
  loading: boolean;
  playersById: Map<string, Player>;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? rows : rows.slice(0, TOP);

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">Standings</h2>
        <span className="text-[11px] text-[#687FA3]/70">Wins, then win %</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60">
        <div className="grid grid-cols-[2rem_1fr_3rem_4rem_3.5rem] items-center gap-2 border-b border-[#687FA3]/10 px-3 py-2 text-[10px] font-black uppercase tracking-[0.15em] text-[#687FA3] sm:px-4">
          <span>#</span>
          <span>Player</span>
          <span className="text-right">P</span>
          <span className="text-right">W–L</span>
          <span className="text-right">Win</span>
        </div>

        {loading ? (
          <div className="space-y-px">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-12 animate-pulse bg-[#22304a]/30" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#687FA3]">No results yet.</p>
        ) : (
          <ol>
            {visible.map((row, i) => {
              const player = playersById.get(row.playerId);
              return (
                <li key={row.playerId}>
                  <Link
                    href={`/players/${row.playerId}`}
                    className="grid grid-cols-[2rem_1fr_3rem_4rem_3.5rem] items-center gap-2 border-b border-[#687FA3]/5 px-3 py-2 text-sm transition-colors last:border-b-0 hover:bg-[#22304a]/40 sm:px-4"
                  >
                    <span
                      className={`font-black italic tabular-nums ${i < 3 ? "text-[#00C8DC]" : "text-[#687FA3]"}`}
                    >
                      {i + 1}
                    </span>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar player={player} size="h-8 w-8" />
                      <span className="min-w-0 truncate font-bold text-white">
                        {player ? playerLabel(player) : "…"}
                      </span>
                    </span>
                    <span className="text-right tabular-nums text-[#9fb0cc]">{row.played}</span>
                    <span className="text-right font-semibold tabular-nums text-white">
                      {row.wins}–{row.losses}
                    </span>
                    <span className="text-right tabular-nums text-[#9fb0cc]">
                      {Math.round(row.winPct * 100)}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {rows.length > TOP && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="w-full rounded-full border border-[#687FA3]/20 py-2 text-xs font-bold text-[#9fb0cc] transition-colors hover:border-[#00C8DC]/40 hover:text-white"
        >
          {showAll ? "Show top 10" : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}
