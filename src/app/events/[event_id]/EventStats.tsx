"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { EventSummary } from "@/lib/eventStats";

type SetTotals = { sets: number; games: number; bagels: number };

/** Sets, games and bagels (6-0 sets) over the given matches. */
function useSetTotals(matchIds: number[]): SetTotals | null {
  const key = matchIds.join(",");
  const [totals, setTotals] = useState<{ key: string; value: SetTotals } | null>(null);

  useEffect(() => {
    if (!key) return;
    let active = true;
    const ids = key.split(",").map(Number);
    (async () => {
      const value: SetTotals = { sets: 0, games: 0, bagels: 0 };
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await supabase
          .from("match_sets")
          .select("team_1_games, team_2_games")
          .in("match_id", ids.slice(i, i + 100));
        if (error) return;
        for (const s of data ?? []) {
          const a = Number(s.team_1_games ?? 0);
          const b = Number(s.team_2_games ?? 0);
          value.sets += 1;
          value.games += a + b;
          if ((a === 6 && b === 0) || (a === 0 && b === 6)) value.bagels += 1;
        }
      }
      if (active) setTotals({ key, value });
    })();
    return () => {
      active = false;
    };
  }, [key]);

  return totals?.key === key ? totals.value : null;
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 px-4 py-3">
      <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]">{label}</div>
      <div className="mt-1 text-2xl font-black italic tabular-nums tracking-tighter text-white">
        {value === null ? (
          <span className="inline-block h-6 w-10 animate-pulse rounded bg-[#22304a] align-middle" />
        ) : (
          value.toLocaleString()
        )}
      </div>
    </div>
  );
}

/** Matches · players · sets · bagels (6-0 sets). */
export default function EventStats({
  summary,
  decidedMatchIds,
  rostersLoading,
}: {
  summary: EventSummary;
  decidedMatchIds: number[];
  rostersLoading: boolean;
}) {
  const totals = useSetTotals(decidedMatchIds);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Stat label="Matches" value={summary.matches} />
      <Stat label="Players" value={rostersLoading ? null : summary.players} />
      <Stat label="Sets" value={totals?.sets ?? null} />
      <Stat label="Bagels" value={totals?.bagels ?? null} />
    </div>
  );
}
