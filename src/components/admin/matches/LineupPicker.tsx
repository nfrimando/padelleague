"use client";

import { useRef } from "react";
import { PlayerPicker } from "./PlayerPicker";
import { winProbability } from "./matchForm";
import type { PlayerOption } from "../useAdminLookups";

/** Four slots: [Team A p1, Team A p2, Team B p1, Team B p2]. */
export type Slots = [string | null, string | null, string | null, string | null];
export const EMPTY_SLOTS: Slots = [null, null, null, null];

export function isFull(slots: Slots): slots is [string, string, string, string] {
  return slots.every((s) => s !== null);
}

export function LineupPicker({
  slots,
  onChange,
  options,
  ratingOf,
}: {
  slots: Slots;
  onChange: (slots: Slots) => void;
  options: PlayerOption[];
  ratingOf: (id: string) => number | null;
}) {
  const refs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  const set = (i: number, id: string | null) => {
    const next = [...slots] as Slots;
    next[i] = id;
    onChange(next);
  };

  // After picking, jump to the next empty slot (the input mounts on the next render).
  const focusNextEmpty = (from: number) => {
    setTimeout(() => {
      for (let k = 1; k <= 4; k++) {
        const j = (from + k) % 4;
        if (refs[j].current) {
          refs[j].current.focus();
          return;
        }
      }
    }, 0);
  };

  const p = isFull(slots)
    ? winProbability(
        [
          [slots[0], slots[1]],
          [slots[2], slots[3]],
        ],
        ratingOf,
      )
    : null;

  const teamAvg = (a: string | null, b: string | null) => {
    const ra = a ? ratingOf(a) : null;
    const rb = b ? ratingOf(b) : null;
    return ra !== null && rb !== null ? ((ra + rb) / 2).toFixed(2) : null;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:grid sm:grid-cols-2">
        {([0, 1] as const).map((team) => {
          const avg = teamAvg(slots[team * 2], slots[team * 2 + 1]);
          return (
            <fieldset key={team} className="space-y-2">
              <legend className="mb-1.5 flex w-full items-baseline justify-between text-xs font-medium text-slate-300">
                <span>Team {team === 0 ? "A" : "B"}</span>
                {avg && <span className="font-mono text-[11px] text-slate-500">avg {avg}</span>}
              </legend>
              {[0, 1].map((k) => {
                const i = team * 2 + k;
                return (
                  <PlayerPicker
                    key={i}
                    ref={refs[i]}
                    label={`Player ${k + 1}`}
                    value={slots[i]}
                    options={options}
                    exclude={slots.filter((s, j): s is string => s !== null && j !== i)}
                    onChange={(id) => set(i, id)}
                    onPicked={() => focusNextEmpty(i)}
                  />
                );
              })}
            </fieldset>
          );
        })}
      </div>
      {p !== null && (
        <div className="space-y-1">
          <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div className="bg-[#00C8DC]" style={{ width: `${Math.round(p * 100)}%` }} />
          </div>
          <p className="flex justify-between text-[11px] text-slate-500">
            <span>Team A {Math.round(p * 100)}% to win</span>
            <span>Team B {Math.round((1 - p) * 100)}%</span>
          </p>
        </div>
      )}
    </div>
  );
}
