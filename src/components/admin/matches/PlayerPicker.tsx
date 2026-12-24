"use client";

import { forwardRef, useId, useMemo, useState } from "react";
import { X } from "lucide-react";
import { inputCls } from "../ui";
import type { PlayerOption } from "../useAdminLookups";

function matches(p: PlayerOption, q: string): boolean {
  return `${p.name} ${p.nickname}`.toLowerCase().includes(q);
}

/**
 * Type-ahead for one player slot. Recently active players come first; players already picked in
 * another slot are hidden. Picking moves focus on via `onPicked`.
 */
export const PlayerPicker = forwardRef<
  HTMLInputElement,
  {
    label: string;
    value: string | null;
    options: PlayerOption[];
    exclude: string[];
    onChange: (id: string | null) => void;
    onPicked?: () => void;
  }
>(function PlayerPicker({ label, value, options, exclude, onChange, onPicked }, ref) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const selected = value ? options.find((o) => o.id === value) ?? null : null;

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = options.filter((o) => !exclude.includes(o.id));
    return (q ? pool.filter((o) => matches(o, q)) : pool).slice(0, 8);
  }, [options, exclude, query]);

  const pick = (id: string) => {
    onChange(id);
    setQuery("");
    setOpen(false);
    onPicked?.();
  };

  if (selected) {
    return (
      <div className="flex min-h-[42px] items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-white">
            {selected.nickname || selected.name}
          </span>
          {selected.nickname && selected.name && selected.nickname !== selected.name && (
            <span className="block truncate text-[11px] text-slate-500">{selected.name}</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {selected.rating !== null && (
            <span className="font-mono text-xs text-[#00C8DC]">{selected.rating.toFixed(2)}</span>
          )}
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`Clear ${label}`}
            className="rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        ref={ref}
        value={query}
        aria-label={label}
        placeholder={label}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && results[active]) {
            e.preventDefault();
            pick(results[active].id);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={inputCls}
      />
      {open && results.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-700 bg-[#0D1524] py-1 shadow-xl"
        >
          {results.map((o, i) => (
            <li key={o.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o.id)}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm ${
                  i === active ? "bg-[#00C8DC]/10 text-white" : "text-slate-300"
                }`}
              >
                <span className="min-w-0 truncate">
                  {o.nickname || o.name}
                  {o.nickname && o.name && o.nickname !== o.name && (
                    <span className="ml-1.5 text-xs text-slate-500">{o.name}</span>
                  )}
                </span>
                {o.rating !== null && (
                  <span className="shrink-0 font-mono text-xs text-slate-500">{o.rating.toFixed(2)}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});
