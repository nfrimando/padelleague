import { MATCH_TYPES } from "@/lib/matches";
import type { MatchFilter } from "@/lib/matchIndex";

/**
 * URL state for /matches: `view` (calendar by default, `?view=feed`), `event`, `type`, `players` (comma-separated,
 * up to 2), `venue` (a court-map venue id), `month` (YYYY-MM) and `day` (YYYY-MM-DD). Defaults write no param.
 */
export type MatchesView = "feed" | "calendar";

export const MAX_FILTER_PLAYERS = 2;

export const TYPE_LABELS: Record<string, string> = {
  group: "Group",
  duel: "Duel",
  semis: "Semis",
  finals: "Finals",
  kotc: "King of the Court",
};

export const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;

type ParamsLike = { get(name: string): string | null };

export function parseView(params: ParamsLike): MatchesView {
  return params.get("view") === "feed" ? "feed" : "calendar";
}

export function parseFilter(params: ParamsLike): MatchFilter {
  const eventRaw = Number.parseInt(params.get("event") ?? "", 10);
  const typeRaw = params.get("type");
  const playerIds = Array.from(
    new Set(
      (params.get("players") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^\d+$/.test(s)),
    ),
  ).slice(0, MAX_FILTER_PLAYERS);

  return {
    event: Number.isInteger(eventRaw) && eventRaw > 0 ? eventRaw : null,
    type: typeRaw && (MATCH_TYPES as readonly string[]).includes(typeRaw) ? typeRaw : null,
    playerIds,
    venue: parseVenueId(params.get("venue")),
  };
}

/** One venue id, or up to 5 joined by commas (a club and its sites). */
function parseVenueId(value: string | null): string | null {
  return value && /^[a-z0-9]+(-[a-z0-9]+)*(,[a-z0-9]+(-[a-z0-9]+)*){0,4}$/.test(value) ? value : null;
}

export function parseMonth(params: ParamsLike): string | null {
  const value = params.get("month");
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

export function parseDay(params: ParamsLike): string | null {
  const value = params.get("day");
  return value && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) ? value : null;
}

/** The URL params for a filter (null removes the param). */
export function filterParams(filter: MatchFilter): Record<string, string | null> {
  return {
    event: filter.event !== null ? String(filter.event) : null,
    type: filter.type,
    players: filter.playerIds.length > 0 ? filter.playerIds.join(",") : null,
    venue: filter.venue,
  };
}

export function activeFilterCount(filter: MatchFilter): number {
  return (
    (filter.event !== null ? 1 : 0) + (filter.type !== null ? 1 : 0) +
    (filter.venue !== null ? 1 : 0) +
    filter.playerIds.length
  );
}
