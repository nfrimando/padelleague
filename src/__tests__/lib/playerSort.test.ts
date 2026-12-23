import { describe, expect, it } from "vitest";
import { parseSortKey, sortPlayers, WINRATE_MIN_MATCHES } from "@/app/players/playerSort";
import type { PlayerCardStats } from "@/lib/usePlayerCards";

function card(id: string, over: Partial<PlayerCardStats> = {}): PlayerCardStats {
  return {
    playerId: id,
    matchesCompleted: 20,
    wins: 10,
    losses: 10,
    firstMatchDate: "2025-01-01",
    lastMatchDate: "2026-12-01",
    form: "",
    streak: 0,
    spark: [],
    latestRating: 3,
    rating30dDelta: null,
    topPartnerId: null,
    topPartnerMatches: 0,
    ...over,
  };
}

const players = [
  { player_id: 1, name: "Ana" },
  { player_id: 2, name: "Ben" },
  { player_id: 3, name: "Cy" },
  { player_id: 4, name: "Dee" }, // never played: no card
];

const ids = (list: typeof players) => list.map((p) => p.player_id);

describe("sortPlayers", () => {
  const cards = new Map([
    ["1", card("1", { latestRating: 3.2, wins: 15, losses: 5, streak: -2, rating30dDelta: -0.1, lastMatchDate: "2026-11-01", firstMatchDate: "2024-08-01" })],
    ["2", card("2", { latestRating: 3.8, wins: 4, losses: 1, matchesCompleted: 5, streak: 4, rating30dDelta: 0.3, lastMatchDate: "2026-12-20", firstMatchDate: "2026-10-01" })],
    ["3", card("3", { latestRating: 3.5, wins: 12, losses: 8, streak: 1, lastMatchDate: "2026-12-10", firstMatchDate: "2025-03-01" })],
  ]);

  it("orders by recent activity by default, players with no matches last", () => {
    expect(ids(sortPlayers(players, cards, "active"))).toEqual([2, 3, 1, 4]);
  });

  it("orders by rating", () => {
    expect(ids(sortPlayers(players, cards, "rating"))).toEqual([2, 3, 1, 4]);
  });

  it(`win % only counts players with ${WINRATE_MIN_MATCHES}+ matches`, () => {
    // Ben is 80% over 5 matches, so he drops below the qualified players (then by rating).
    expect(ids(sortPlayers(players, cards, "winrate"))).toEqual([1, 3, 2, 4]);
  });

  it("orders by 30-day change, missing values last", () => {
    expect(ids(sortPlayers(players, cards, "hot"))).toEqual([2, 1, 3, 4]);
  });

  it("in On fire, players without a 30-day change follow by recency, not rating", () => {
    const quiet = new Map([
      ["1", card("1", { latestRating: 4.5, rating30dDelta: null, lastMatchDate: "2026-06-01" })],
      ["2", card("2", { latestRating: 2.5, rating30dDelta: null, lastMatchDate: "2026-12-15" })],
      ["3", card("3", { latestRating: 3.0, rating30dDelta: 0.2 })],
    ]);
    expect(ids(sortPlayers(players, quiet, "hot"))).toEqual([3, 2, 1, 4]);
  });

  it("orders by streak and by debut", () => {
    expect(ids(sortPlayers(players, cards, "streak"))).toEqual([2, 3, 1, 4]);
    expect(ids(sortPlayers(players, cards, "new"))).toEqual([2, 3, 1, 4]);
  });
});

describe("parseSortKey", () => {
  it("falls back to the default for unknown values", () => {
    expect(parseSortKey("rating")).toBe("rating");
    expect(parseSortKey("bogus")).toBe("hot");
    expect(parseSortKey(null)).toBe("hot");
  });
});
