"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { RosterPlayer } from "./useEventSignups";
import { PlayerAvatar, playerLabel } from "../PlayerFaces";

/** Roster names and photos are masked by the API for non-members. */
function Card({ p }: { p: RosterPlayer }) {
  return (
    <Link
      href={p.player_id != null ? `/players/${p.player_id}` : "#"}
      className="flex items-center gap-3 rounded-xl border border-[#687FA3]/10 bg-[#162032]/60 px-3 py-2 transition-colors hover:border-[#00C8DC]/30"
    >
      <PlayerAvatar player={p} size="h-9 w-9" />
      <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{playerLabel(p)}</span>
      {p.latest_rating != null && (
        <span className="shrink-0 rounded-full bg-[#00C8DC]/10 px-2 py-0.5 text-xs font-bold tabular-nums text-[#00C8DC]">
          {p.latest_rating.toFixed(2)}
        </span>
      )}
    </Link>
  );
}

/** Accepted players; on paired events, teams first. */
export default function EventRoster({
  roster,
  playerLimit,
  hiddenFromOthers,
}: {
  roster: RosterPlayer[];
  playerLimit: number | null | undefined;
  /** Admins see a hidden roster; say so. */
  hiddenFromOthers: boolean;
}) {
  const { pairs, solos } = useMemo(() => {
    const pairs = new Map<string, RosterPlayer[]>();
    const solos: RosterPlayer[] = [];
    for (const row of roster) {
      if (!row.pair_id) {
        solos.push(row);
        continue;
      }
      pairs.set(row.pair_id, [...(pairs.get(row.pair_id) ?? []), row]);
    }
    return { pairs: Array.from(pairs.entries()), solos };
  }, [roster]);

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
          Signed up
          {hiddenFromOthers && <span className="ml-2 normal-case tracking-normal text-amber-300/80">hidden from players</span>}
        </h2>
        <span className="text-xs tabular-nums text-[#687FA3]">
          {roster.length}
          {playerLimit ? ` / ${playerLimit}` : ""} players
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {pairs.map(([pairId, rows]) => (
          <div
            key={pairId}
            className="space-y-2 rounded-2xl border border-[#00C8DC]/20 bg-[#00C8DC]/5 p-2 sm:col-span-2"
          >
            <span className="px-1 text-[10px] font-black uppercase tracking-[0.2em] text-[#00C8DC]">Team</span>
            {rows.map((p, i) => (
              <Card key={p.player_id ?? i} p={p} />
            ))}
          </div>
        ))}
        {solos.map((p, i) => (
          <Card key={p.player_id ?? `solo-${i}`} p={p} />
        ))}
      </div>
    </section>
  );
}
