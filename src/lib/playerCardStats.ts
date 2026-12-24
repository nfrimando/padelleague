// Row mapping for the `get_player_cards` RPC, shared by the client hook
// (usePlayerCards) and server code (the share card).

/** Per-player card stats from the `get_player_cards` RPC (no identity fields). */
export type PlayerCardStats = {
  playerId: string;
  matchesCompleted: number;
  wins: number;
  losses: number;
  firstMatchDate: string | null;
  lastMatchDate: string | null;
  /** Last 5 results, newest first: "W" | "L" | "-" (no winner recorded). */
  form: string;
  /** +n = n wins in a row, -n = n losses in a row. */
  streak: number;
  /** Last 12 ledger ratings, oldest → newest. */
  spark: number[];
  latestRating: number | null;
  rating30dDelta: number | null;
  topPartnerId: string | null;
  topPartnerMatches: number;
};

export type PlayerCardRow = {
  player_id: number;
  matches_completed: number | null;
  wins: number | null;
  losses: number | null;
  first_match_date: string | null;
  last_match_date: string | null;
  form: string | null;
  streak: number | null;
  spark: Array<number | string> | null;
  latest_rating: number | string | null;
  rating_30d_delta: number | string | null;
  top_partner_id: number | null;
  top_partner_matches: number | null;
};

const toNum = (v: number | string | null | undefined): number | null => {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function mapPlayerCardRow(row: PlayerCardRow): PlayerCardStats {
  return {
    playerId: String(row.player_id),
    matchesCompleted: row.matches_completed ?? 0,
    wins: row.wins ?? 0,
    losses: row.losses ?? 0,
    firstMatchDate: row.first_match_date ?? null,
    lastMatchDate: row.last_match_date ?? null,
    form: row.form ?? "",
    streak: row.streak ?? 0,
    spark: (row.spark ?? [])
      .map((v) => toNum(v))
      .filter((v): v is number => v !== null),
    latestRating: toNum(row.latest_rating),
    rating30dDelta: toNum(row.rating_30d_delta),
    topPartnerId: row.top_partner_id != null ? String(row.top_partner_id) : null,
    topPartnerMatches: row.top_partner_matches ?? 0,
  };
}
