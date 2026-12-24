import { describe, it, expect } from "vitest";
import {
  homeCourt,
  parseShareFormat,
  shapeShareCard,
  sparkPath,
  streakLabel,
  type ShareCardStatsRow,
  type VenueRef,
} from "@/lib/share/playerCard";
import { buildClubIndex } from "@/lib/courts/passport";

const venues: VenueRef[] = [
  { venue_id: "greenfield", name: "Greenfield", parent_venue_id: null },
  { venue_id: "pavilion", name: "Play Padel Pavilion", parent_venue_id: "greenfield" },
  { venue_id: "bgc", name: "MPC BGC", parent_venue_id: null },
];

const stats = (o: Partial<ShareCardStatsRow> = {}): ShareCardStatsRow => ({
  matchesCompleted: 10,
  wins: 6,
  losses: 4,
  firstMatchDate: "2024-07-13",
  form: "WWLWL",
  streak: 2,
  spark: [3, 3.1, 3.2],
  latestRating: 3.2,
  rating30dDelta: 0.15,
  topPartnerMatches: 5,
  ...o,
});

describe("homeCourt", () => {
  it("counts a site's matches under its club", () => {
    expect(homeCourt(["pavilion", "pavilion", "bgc", "greenfield", "bgc"], venues)).toEqual({
      name: "Greenfield",
      matches: 3,
    });
  });

  it("skips unlinked and unknown venues", () => {
    expect(homeCourt([null, "nowhere", "bgc"], venues)).toEqual({ name: "MPC BGC", matches: 1 });
    expect(homeCourt([null], venues)).toBeNull();
  });

  it("breaks ties by name", () => {
    expect(homeCourt(["bgc", "greenfield"], venues)?.name).toBe("Greenfield");
  });
});

describe("shapeShareCard", () => {
  it("shapes the public stats", () => {
    const card = shapeShareCard({
      playerId: "7",
      nickname: " Nigs ",
      stats: stats(),
      partnerNickname: "JR",
      homeCourt: { name: "Greenfield", matches: 3 },
    });
    expect(card).toMatchObject({
      nickname: "Nigs",
      rating: 3.2,
      matches: 10,
      winRate: 60,
      sinceYear: 2024,
      partner: { nickname: "JR", matches: 5 },
      homeCourt: { name: "Greenfield", matches: 3 },
    });
  });

  it("copes with a player who has no matches, partner or nickname", () => {
    const card = shapeShareCard({ playerId: "9", nickname: null, stats: null, partnerNickname: null, homeCourt: null });
    expect(card).toMatchObject({
      nickname: "Player 9",
      rating: null,
      matches: 0,
      winRate: null,
      sinceYear: null,
      partner: null,
      homeCourt: null,
      spark: [],
    });
  });

  it("drops the partner when there are no shared matches", () => {
    const card = shapeShareCard({ playerId: "7", nickname: "A", stats: stats({ topPartnerMatches: 0 }), partnerNickname: "B", homeCourt: null });
    expect(card.partner).toBeNull();
  });
});

describe("helpers", () => {
  it("parses the format, defaulting to story", () => {
    expect(parseShareFormat("post")).toBe("post");
    expect(parseShareFormat("og")).toBe("og");
    expect(parseShareFormat("nope")).toBe("story");
    expect(parseShareFormat(null)).toBe("story");
  });

  it("labels only streaks of 2 or more", () => {
    expect(streakLabel(3)).toBe("3 wins in a row");
    expect(streakLabel(-2)).toBe("2 losses in a row");
    expect(streakLabel(1)).toBeNull();
    expect(streakLabel(0)).toBeNull();
  });

  it("draws a sparkline only with 2+ points, flat lines included", () => {
    expect(sparkPath([3], 100, 50)).toBe("");
    expect(sparkPath([1, 2], 100, 50, 0)).toBe("M0.0 50.0 L100.0 0.0");
    expect(sparkPath([2, 2], 100, 50, 0)).toBe("M0.0 50.0 L100.0 50.0");
  });
});

describe("buildClubIndex", () => {
  it("rolls sites up to their club and counts league clubs once", () => {
    const index = buildClubIndex(venues, [
      { venue_id: "pavilion", matches_completed: 4 },
      { venue_id: "greenfield", matches_completed: 10 },
      { venue_id: "bgc", matches_completed: 0 },
    ]);
    expect(index.clubOf.get("pavilion")).toBe("greenfield");
    expect([...index.names.keys()].sort()).toEqual(["bgc", "greenfield"]);
    expect(index.leagueClubs).toBe(1);
  });
});
