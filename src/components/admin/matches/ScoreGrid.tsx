"use client";

import { useMemo } from "react";
import { parseScore, previewRatings, type Lineup, type SetDraft } from "./matchForm";
import type { PlayerOption } from "../useAdminLookups";

const boxCls =
  "h-11 w-12 rounded-lg border border-slate-700 bg-slate-900/80 text-center font-mono text-lg text-white focus:border-[#00C8DC]/60 focus:outline-none focus:ring-2 focus:ring-[#00C8DC]/20";

/**
 * Set-by-set score entry. The third set appears only when the first two are split. Shows the
 * winner and each player's rating change live (same v3 calculation the server runs).
 */
export function ScoreGrid({
  drafts,
  onChange,
  teamNames,
  lineup,
  ratingOf,
  byId,
  autoFocus,
}: {
  drafts: SetDraft[];
  onChange: (drafts: SetDraft[]) => void;
  teamNames: [string, string];
  lineup: Lineup | null;
  ratingOf: (id: string) => number | null;
  byId: Map<string, PlayerOption>;
  autoFocus?: boolean;
}) {
  const score = useMemo(() => parseScore(drafts), [drafts]);
  const preview = useMemo(
    () => (lineup && score.winner ? previewRatings(lineup, score.sets, ratingOf) : null),
    [lineup, score, ratingOf],
  );

  const showThird = score.needsThirdSet || !!drafts[2]?.a || !!drafts[2]?.b;
  const setCount = showThird ? 3 : 2;

  const update = (i: number, side: "a" | "b", value: string) => {
    const clean = value.replace(/\D/g, "").slice(0, 2);
    const next = drafts.map((d, j) => (j === i ? { ...d, [side]: clean } : d));
    onChange(next);
    // Single-digit scores are the norm: hop to the next box after one digit (not after "1", which
    // may become 10 in a super tiebreak).
    if (clean.length === 1 && clean !== "1") {
      const order = Array.from({ length: setCount }, (_, s) => [`${s}a`, `${s}b`]).flat();
      const nextKey = order[order.indexOf(`${i}${side}`) + 1];
      if (nextKey) document.getElementById(`score-${nextKey}`)?.focus();
    }
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-y-1.5">
          <thead>
            <tr className="text-[11px] text-slate-500">
              <th className="text-left font-medium" />
              {Array.from({ length: setCount }, (_, i) => (
                <th key={i} className="w-14 text-center font-medium">
                  {i === 2 ? "Decider" : `Set ${i + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["a", "b"] as const).map((side, t) => (
              <tr key={side}>
                <td className="max-w-0 pr-2">
                  <span
                    className={`block truncate text-sm ${
                      score.winner === t + 1 ? "font-semibold text-[#00C8DC]" : "text-slate-300"
                    }`}
                  >
                    {score.winner === t + 1 && "✓ "}
                    {teamNames[t]}
                  </span>
                </td>
                {Array.from({ length: setCount }, (_, i) => (
                  <td key={i} className="text-center">
                    <input
                      id={`score-${i}${side}`}
                      inputMode="numeric"
                      aria-label={`${teamNames[t]} set ${i + 1}`}
                      autoFocus={autoFocus && i === 0 && side === "a"}
                      value={drafts[i]?.[side] ?? ""}
                      onChange={(e) => update(i, side, e.target.value)}
                      onFocus={(e) => e.target.select()}
                      className={boxCls}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {score.error && <p className="text-xs text-rose-300">{score.error}</p>}
      {!score.error && score.warning && <p className="text-xs text-amber-300">{score.warning}</p>}

      {preview && (
        <ul className="grid grid-cols-1 gap-1.5 rounded-xl border border-slate-800 p-2.5 sm:grid-cols-2">
          {preview.map((r) => {
            const p = byId.get(r.playerId);
            return (
              <li key={r.playerId} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-slate-300">{p?.nickname || p?.name || r.playerId}</span>
                <span className="shrink-0 font-mono">
                  <span className="text-slate-500">{r.pre.toFixed(2)} → </span>
                  <span className="text-white">{r.post.toFixed(2)}</span>
                  <span className={`ml-1.5 ${r.delta >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                    {r.delta >= 0 ? "+" : ""}
                    {r.delta.toFixed(2)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
