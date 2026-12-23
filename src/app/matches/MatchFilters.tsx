"use client";

import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { MATCH_TYPES } from "@/lib/matches";
import type { MatchFilter } from "@/lib/matchIndex";
import { usePlayerSearch } from "@/lib/usePlayerSearch";
import type { Player } from "@/lib/types";
import { MAX_FILTER_PLAYERS, typeLabel } from "./matchParams";

export type EventOption = { id: number; label: string };

export const playerDisplayName = (player: Player | undefined) =>
  player ? player.nickname || player.name || "Player" : "…";

const SECTION_LABEL =
  "mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#687FA3]";

function chipClass(active: boolean) {
  return `rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 ${
    active
      ? "border-[#00C8DC]/50 bg-[#00C8DC]/15 text-[#00C8DC]"
      : "border-[#687FA3]/20 bg-[#0E1523] text-[#687FA3] hover:border-[#00C8DC]/40 hover:text-white"
  }`;
}

/**
 * The body of the /matches filter popover: event, match type and up to two
 * players. Player names follow the privacy rule (nicknames for visitors).
 */
export default function MatchFilters({
  filter,
  onChange,
  events,
  players,
  playersById,
  playersLoading,
}: {
  filter: MatchFilter;
  onChange: (filter: MatchFilter) => void;
  events: EventOption[];
  players: Player[];
  playersById: Map<string, Player>;
  playersLoading: boolean;
}) {
  const [query, setQuery] = useState("");
  const results = usePlayerSearch(players, query);
  const suggestions = useMemo(
    () =>
      query.trim()
        ? results.filter((p) => !filter.playerIds.includes(String(p.player_id))).slice(0, 6)
        : [],
    [results, query, filter.playerIds],
  );
  const canAddPlayer = filter.playerIds.length < MAX_FILTER_PLAYERS;

  const addPlayer = (player: Player) => {
    onChange({ ...filter, playerIds: [...filter.playerIds, String(player.player_id)] });
    setQuery("");
  };

  return (
    <div className="space-y-5">
      {/* Players */}
      <div>
        <div className={SECTION_LABEL}>
          Players <span className="normal-case tracking-normal text-[#687FA3]/60">· up to 2, for head to head</span>
        </div>
        {filter.playerIds.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {filter.playerIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() =>
                  onChange({ ...filter, playerIds: filter.playerIds.filter((p) => p !== id) })
                }
                aria-label={`Remove ${playerDisplayName(playersById.get(id))}`}
                className="flex items-center gap-1.5 rounded-full border border-[#00C8DC]/50 bg-[#00C8DC]/15 py-1.5 pl-3 pr-2 text-xs font-bold text-[#00C8DC] transition-colors hover:bg-[#00C8DC]/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
              >
                {playerDisplayName(playersById.get(id))}
                <X size={12} />
              </button>
            ))}
          </div>
        )}
        {canAddPlayer && (
          <div className="relative">
            <div className="flex h-9 items-center gap-2 rounded-full border border-[#687FA3]/20 bg-[#0E1523] px-3 focus-within:border-[#00C8DC]/50">
              <Search size={14} className="shrink-0 text-[#687FA3]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && suggestions[0]) {
                    e.preventDefault();
                    addPlayer(suggestions[0]);
                  }
                }}
                placeholder={playersLoading ? "Loading players…" : "Find a player…"}
                aria-label="Find a player"
                className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-[#687FA3]/70 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            {suggestions.length > 0 && (
              <ul className="mt-1.5 overflow-hidden rounded-xl border border-[#687FA3]/15 bg-[#0E1523]">
                {suggestions.map((player) => (
                  <li key={String(player.player_id)}>
                    <button
                      type="button"
                      onClick={() => addPlayer(player)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-white transition-colors hover:bg-[#1a2540] focus:outline-none focus-visible:bg-[#1a2540]"
                    >
                      <span className="truncate font-bold">{playerDisplayName(player)}</span>
                      {player.nickname && player.name && player.name !== player.nickname && (
                        <span className="truncate text-xs text-[#687FA3]">{player.name}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() && !playersLoading && suggestions.length === 0 && (
              <p className="mt-1.5 px-1 text-xs text-[#687FA3]">No players found.</p>
            )}
          </div>
        )}
      </div>

      {/* Type */}
      <div>
        <div className={SECTION_LABEL}>Match type</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...filter, type: null })}
            className={chipClass(filter.type === null)}
          >
            All
          </button>
          {MATCH_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={filter.type === type}
              onClick={() => onChange({ ...filter, type: filter.type === type ? null : type })}
              className={chipClass(filter.type === type)}
            >
              {typeLabel(type)}
            </button>
          ))}
        </div>
      </div>

      {/* Event */}
      <div>
        <div className={SECTION_LABEL}>Event</div>
        <div className="max-h-52 overflow-y-auto rounded-xl border border-[#687FA3]/15 bg-[#0E1523] p-1">
          {[{ id: null as number | null, label: "All events" }, ...events].map((event) => {
            const selected = filter.event === event.id;
            return (
              <button
                key={event.id ?? "all"}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ ...filter, event: event.id })}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[#1a2540] focus:outline-none focus-visible:bg-[#1a2540] ${
                  selected ? "font-bold text-[#00C8DC]" : "text-white"
                }`}
              >
                <span className="truncate">{event.label}</span>
                {selected && <Check size={14} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
