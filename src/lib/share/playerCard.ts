// The shareable player card: public data only (nickname, never name or photo),
// so the PNG is safe to serve to anyone. Pure helpers, tested in
// src/__tests__/lib/playerShareCard.test.ts.

export type ShareCardFormat = "story" | "post" | "og";

export const SHARE_CARD_SIZES: Record<ShareCardFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  og: { width: 1200, height: 630 },
};

export function parseShareFormat(value: string | null | undefined): ShareCardFormat {
  return value === "post" || value === "og" ? value : "story";
}

export type ShareCard = {
  playerId: string;
  nickname: string;
  rating: number | null;
  rating30dDelta: number | null;
  /** Last ratings, oldest → newest. */
  spark: number[];
  matches: number;
  wins: number;
  losses: number;
  /** Rounded %, null with no completed matches. */
  winRate: number | null;
  /** +n = n wins in a row, -n = n losses in a row. */
  streak: number;
  /** Last 5 results, newest first ("W" | "L" | "-"). */
  form: string;
  sinceYear: number | null;
  partner: { nickname: string; matches: number } | null;
  homeCourt: { name: string; matches: number } | null;
};

export type ShareCardStatsRow = {
  matchesCompleted: number;
  wins: number;
  losses: number;
  firstMatchDate: string | null;
  form: string;
  streak: number;
  spark: number[];
  latestRating: number | null;
  rating30dDelta: number | null;
  topPartnerMatches: number;
};

export type VenueRef = { venue_id: string; name: string; parent_venue_id: string | null };

/**
 * The club with the most completed matches. A site's matches count under its
 * club (`parent_venue_id`). Ties go to the club name first alphabetically.
 */
export function homeCourt(
  venueIds: Array<string | null>,
  venues: VenueRef[],
): { name: string; matches: number } | null {
  const byId = new Map(venues.map((v) => [v.venue_id, v]));
  const counts = new Map<string, number>();
  for (const id of venueIds) {
    if (!id) continue;
    const v = byId.get(id);
    if (!v) continue;
    const club = v.parent_venue_id && byId.has(v.parent_venue_id) ? v.parent_venue_id : v.venue_id;
    counts.set(club, (counts.get(club) ?? 0) + 1);
  }
  let best: { name: string; matches: number } | null = null;
  for (const [club, n] of counts) {
    const name = byId.get(club)?.name ?? club;
    if (!best || n > best.matches || (n === best.matches && name.localeCompare(best.name) < 0)) {
      best = { name, matches: n };
    }
  }
  return best;
}

export function shapeShareCard(input: {
  playerId: string;
  nickname: string | null;
  stats: ShareCardStatsRow | null;
  partnerNickname: string | null;
  homeCourt: { name: string; matches: number } | null;
}): ShareCard {
  const s = input.stats;
  const matches = s?.matchesCompleted ?? 0;
  const wins = s?.wins ?? 0;
  const losses = s?.losses ?? 0;
  const decided = wins + losses;
  const year = s?.firstMatchDate ? Number(s.firstMatchDate.slice(0, 4)) : NaN;
  return {
    playerId: input.playerId,
    nickname: input.nickname?.trim() || `Player ${input.playerId}`,
    rating: s?.latestRating ?? null,
    rating30dDelta: s?.rating30dDelta ?? null,
    spark: s?.spark ?? [],
    matches,
    wins,
    losses,
    winRate: decided > 0 ? Math.round((wins / decided) * 100) : null,
    streak: s?.streak ?? 0,
    form: s?.form ?? "",
    sinceYear: Number.isFinite(year) ? year : null,
    partner:
      input.partnerNickname && (s?.topPartnerMatches ?? 0) > 0
        ? { nickname: input.partnerNickname, matches: s!.topPartnerMatches }
        : null,
    homeCourt: input.homeCourt,
  };
}

/** SVG path for the sparkline in a w×h box (empty with fewer than 2 points). */
export function sparkPath(values: number[], w: number, h: number, pad = 4): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = pad + (1 - (v - min) / span) * (h - pad * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function streakLabel(streak: number): string | null {
  if (streak >= 2) return `${streak} wins in a row`;
  if (streak <= -2) return `${-streak} losses in a row`;
  return null;
}

export function shareCardUrl(playerId: string | number, format: ShareCardFormat): string {
  return `/players/${encodeURIComponent(String(playerId))}/card?format=${format}`;
}
