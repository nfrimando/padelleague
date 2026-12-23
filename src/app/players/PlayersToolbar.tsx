"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  Check,
  Clock,
  Flame,
  Percent,
  Search,
  Sparkles,
  Star,
  Swords,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { DEFAULT_SORT, SORT_OPTIONS, sortLabel, type PlayerSortKey } from "./playerSort";

const SORT_ICONS: Record<PlayerSortKey, LucideIcon> = {
  active: Clock,
  rating: Star,
  hot: TrendingUp,
  winrate: Percent,
  matches: Swords,
  streak: Flame,
  new: Sparkles,
};

type Props = {
  query: string;
  onQueryChange: (value: string) => void;
  sort: PlayerSortKey;
  onSortChange: (key: PlayerSortKey) => void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/**
 * Title row for /players: the title, a search icon that expands into an input
 * (also opened with "/"), and a sort menu.
 */
export default function PlayersToolbar({ query, onQueryChange, sort, onSortChange }: Props) {
  const [searchOpen, setSearchOpen] = useState(() => query.trim().length > 0);
  const inputRef = useRef<HTMLInputElement>(null);

  const openSearch = () => {
    setSearchOpen(true);
    // The input is always mounted, so it can take focus straight away.
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const closeSearch = () => {
    onQueryChange("");
    setSearchOpen(false);
    inputRef.current?.blur();
  };

  // "/" opens search from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      setSearchOpen(true);
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasQuery = query.trim().length > 0;

  return (
    <div className="relative flex h-11 items-center justify-between gap-2">
      <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white">
        Players
      </h1>

      <div className="flex items-center gap-2">
        {/* Search: a round icon that grows into a pill. On mobile the open
            pill covers the whole row, title included. */}
        <div
          className={`flex h-10 items-center overflow-hidden rounded-full border bg-[#162032] transition-[width,border-color,box-shadow] duration-300 ease-out ${
            searchOpen
              ? "absolute inset-y-0.5 left-0 right-0 z-10 border-[#00C8DC]/50 shadow-[0_0_0_3px_rgba(0,200,220,0.12)] sm:static sm:w-72"
              : "w-10 border-[#687FA3]/20 hover:border-[#00C8DC]/40"
          }`}
        >
          <button
            type="button"
            onClick={searchOpen ? () => inputRef.current?.focus() : openSearch}
            aria-label="Search players"
            aria-expanded={searchOpen}
            tabIndex={searchOpen ? -1 : 0}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#687FA3] transition-colors hover:text-[#00C8DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
          >
            <Search size={16} className={searchOpen ? "text-[#00C8DC]" : undefined} />
            {!searchOpen && hasQuery && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#00C8DC] shadow-[0_0_6px_rgba(0,200,220,0.8)]" />
            )}
          </button>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                closeSearch();
              }
            }}
            onBlur={() => {
              if (!hasQuery) setSearchOpen(false);
            }}
            tabIndex={searchOpen ? 0 : -1}
            aria-hidden={!searchOpen}
            placeholder="Name or nickname…"
            aria-label="Search players by name or nickname"
            className="min-w-0 flex-1 bg-transparent pr-1 text-sm text-white placeholder:text-[#687FA3]/70 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {searchOpen && (
            <button
              type="button"
              aria-label="Clear and close search"
              // Keep focus off the button so the input's blur doesn't fire first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={closeSearch}
              className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#687FA3] transition-colors hover:bg-[#0E1523] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <SortMenu sort={sort} onSortChange={onSortChange} />
      </div>
    </div>
  );
}

function SortMenu({
  sort,
  onSortChange,
}: {
  sort: PlayerSortKey;
  onSortChange: (key: PlayerSortKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const focusItem = (index: number) => {
    const n = SORT_OPTIONS.length;
    itemRefs.current[(index + n) % n]?.focus();
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      const current = SORT_OPTIONS.findIndex((o) => o.key === sort);
      requestAnimationFrame(() => focusItem(Math.max(current, 0)));
    }
  };

  const choose = (key: PlayerSortKey) => {
    onSortChange(key);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const CurrentIcon = SORT_ICONS[sort];
  const isDefault = sort === DEFAULT_SORT;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Sort players: ${sortLabel(sort)}`}
        className={`flex h-10 items-center gap-2 rounded-full border bg-[#162032] px-3.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 ${
          isDefault
            ? "border-[#687FA3]/20 text-[#687FA3] hover:border-[#00C8DC]/40 hover:text-white"
            : "border-[#00C8DC]/40 text-[#00C8DC]"
        }`}
      >
        <ArrowUpDown size={14} className="shrink-0" />
        <span className="hidden sm:inline text-[#687FA3]">Sort</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <CurrentIcon size={13} className="hidden sm:block" />
          {sortLabel(sort)}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Sort players"
          onKeyDown={(e) => {
            const index = itemRefs.current.findIndex((el) => el === document.activeElement);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              focusItem(index + 1);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              focusItem(index - 1);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setOpen(false);
              buttonRef.current?.focus();
            } else if (e.key === "Tab") {
              setOpen(false);
            }
          }}
          className="absolute right-0 top-full z-30 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-[#687FA3]/20 bg-[#121b2c]/95 p-1.5 shadow-[0_20px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur motion-safe:animate-card-in"
        >
          {SORT_OPTIONS.map((option, i) => {
            const Icon = SORT_ICONS[option.key];
            const selected = option.key === sort;
            return (
              <button
                key={option.key}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => choose(option.key)}
                className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors focus:outline-none focus-visible:bg-[#1a2540] hover:bg-[#1a2540] ${
                  selected ? "bg-[#00C8DC]/10" : ""
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    selected
                      ? "bg-[#00C8DC]/15 text-[#00C8DC]"
                      : "bg-[#0E1523] text-[#687FA3] group-hover:text-white"
                  }`}
                >
                  <Icon size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm font-bold leading-tight ${selected ? "text-[#00C8DC]" : "text-white"}`}
                  >
                    {option.label}
                  </span>
                  <span className="block truncate text-[11px] leading-tight text-[#687FA3]">
                    {option.hint}
                  </span>
                </span>
                {selected && <Check size={14} className="shrink-0 text-[#00C8DC]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
