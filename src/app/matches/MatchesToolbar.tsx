"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, List, SlidersHorizontal, X } from "lucide-react";
import type { MatchFilter } from "@/lib/matchIndex";
import { activeFilterCount, typeLabel, type MatchesView } from "./matchParams";
import { AddMatchButton } from "@/components/matches/AddMatchButton";

const VIEWS: Array<{ key: MatchesView; label: string; icon: typeof List }> = [
  { key: "calendar", label: "Calendar", icon: CalendarDays },
  { key: "feed", label: "Feed", icon: List },
];

/**
 * Title row for /matches: the title, a Calendar | Feed switch and a filter
 * popover (its body is passed in as `filters`).
 */
export default function MatchesToolbar({
  view,
  onViewChange,
  filter,
  filters,
  onFiltersOpen,
  onClearFilters,
}: {
  view: MatchesView;
  onViewChange: (view: MatchesView) => void;
  filter: MatchFilter;
  filters: ReactNode;
  onFiltersOpen: () => void;
  onClearFilters: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const count = activeFilterCount(filter);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const toggle = () => {
    if (!open) onFiltersOpen();
    setOpen(!open);
  };

  return (
    <div className="flex h-11 items-center justify-between gap-2">
      <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white">
        Matches
      </h1>

      <div className="flex items-center gap-2">
        {/* Members: hidden on phones, where the nav already has the + button. */}
        <AddMatchButton className="hidden h-10 sm:inline-flex" />

        {/* Calendar | Feed */}
        <div
          role="tablist"
          aria-label="Matches view"
          className="flex h-10 items-center rounded-full border border-[#687FA3]/20 bg-[#162032] p-1"
        >
          {VIEWS.map(({ key, label, icon: Icon }) => {
            const selected = view === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={label}
                onClick={() => onViewChange(key)}
                className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 ${
                  selected
                    ? "bg-[#00C8DC]/15 text-[#00C8DC]"
                    : "text-[#687FA3] hover:text-white"
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div ref={rootRef} className="relative">
          <button
            ref={buttonRef}
            type="button"
            onClick={toggle}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={count > 0 ? `Filters (${count} active)` : "Filters"}
            className={`flex h-10 items-center gap-2 rounded-full border bg-[#162032] px-3.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 ${
              count > 0
                ? "border-[#00C8DC]/40 text-[#00C8DC]"
                : "border-[#687FA3]/20 text-[#687FA3] hover:border-[#00C8DC]/40 hover:text-white"
            }`}
          >
            <SlidersHorizontal size={14} className="shrink-0" />
            <span className="hidden sm:inline">Filter</span>
            {count > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#00C8DC] px-1.5 text-[10px] font-black text-[#0E1523]">
                {count}
              </span>
            )}
          </button>

          {open && (
            <div
              role="dialog"
              aria-label="Filter matches"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setOpen(false);
                  buttonRef.current?.focus();
                }
              }}
              className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] origin-top-right rounded-2xl border border-[#687FA3]/20 bg-[#121b2c]/95 p-4 shadow-[0_20px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur motion-safe:animate-card-in"
            >
              {filters}
              <div className="mt-5 flex items-center justify-between border-t border-[#687FA3]/10 pt-3">
                <button
                  type="button"
                  onClick={onClearFilters}
                  disabled={count === 0}
                  className="text-xs font-bold text-[#687FA3] transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className="rounded-full bg-[#00C8DC] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-[#0E1523] transition-colors hover:bg-white"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Removable chips for the active filters, shown under the toolbar. */
export function ActiveFilterChips({
  filter,
  eventLabel,
  playerLabel,
  venueLabel,
  onChange,
}: {
  filter: MatchFilter;
  eventLabel: (id: number) => string;
  playerLabel: (id: string) => string;
  venueLabel: (id: string) => string;
  onChange: (filter: MatchFilter) => void;
}) {
  const chips: Array<{ key: string; label: string; remove: () => void }> = [
    ...filter.playerIds.map((id) => ({
      key: `p-${id}`,
      label: playerLabel(id),
      remove: () =>
        onChange({ ...filter, playerIds: filter.playerIds.filter((p) => p !== id) }),
    })),
    ...(filter.type !== null
      ? [{ key: "type", label: typeLabel(filter.type), remove: () => onChange({ ...filter, type: null }) }]
      : []),
    ...(filter.event !== null
      ? [{ key: "event", label: eventLabel(filter.event), remove: () => onChange({ ...filter, event: null }) }]
      : []),
    ...(filter.venue !== null
      ? [{ key: "venue", label: venueLabel(filter.venue), remove: () => onChange({ ...filter, venue: null }) }]
      : []),
  ];
  if (chips.length === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.remove}
          aria-label={`Remove filter ${chip.label}`}
          className="flex items-center gap-1.5 rounded-full border border-[#00C8DC]/30 bg-[#00C8DC]/10 py-1 pl-3 pr-2 text-xs font-bold text-[#00C8DC] transition-colors hover:bg-[#00C8DC]/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
        >
          {chip.label}
          <X size={12} />
        </button>
      ))}
    </div>
  );
}
