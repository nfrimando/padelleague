import { describe, expect, it } from "vitest";
import {
  isStandardSet,
  newMatchDefaults,
  parseScore,
  previewRatings,
  scoreBlocker,
  todayLocal,
  winProbability,
  type Lineup,
  type SetDraft,
} from "@/components/admin/matches/matchForm";
import { calculateRatings } from "@/lib/ratingCalculator";

const s = (...pairs: Array<[string, string]>): SetDraft[] => {
  const drafts = pairs.map(([a, b]) => ({ a, b }));
  while (drafts.length < 3) drafts.push({ a: "", b: "" });
  return drafts;
};

describe("parseScore", () => {
  it("decides a straight-sets win and ignores a stray third set", () => {
    const score = parseScore(s(["6", "3"], ["6", "4"], ["1", "6"]));
    expect(score.winner).toBe(1);
    expect(score.sets).toHaveLength(2);
    expect(score.needsThirdSet).toBe(false);
    expect(scoreBlocker(score)).toBeNull();
  });

  it("asks for a deciding set when the first two are split", () => {
    const score = parseScore(s(["6", "3"], ["4", "6"]));
    expect(score.winner).toBeNull();
    expect(score.needsThirdSet).toBe(true);
    expect(scoreBlocker(score)).toBe("Enter the deciding set.");
  });

  it("counts the deciding set", () => {
    const score = parseScore(s(["6", "3"], ["4", "6"], ["5", "7"]));
    expect(score.winner).toBe(2);
    expect(score.sets).toHaveLength(3);
  });

  it("blocks tied and half-filled sets", () => {
    expect(parseScore(s(["6", "6"])).error).toBe("Set 1 can't be tied.");
    expect(parseScore(s(["6", ""])).error).toBe("Set 1: enter both scores.");
    expect(scoreBlocker(parseScore(s()))).toBe("Enter the set scores.");
    expect(scoreBlocker(parseScore(s(["6", "2"])))).toBe("Enter the second set.");
  });

  it("warns, but allows, unusual scores like a super tiebreak", () => {
    const score = parseScore(s(["6", "3"], ["3", "6"], ["10", "8"]));
    expect(score.winner).toBe(1);
    expect(score.warning).toMatch(/Set 3/);
    expect(scoreBlocker(score)).toBeNull();
  });

  it("knows standard sets", () => {
    expect(isStandardSet(6, 4)).toBe(true);
    expect(isStandardSet(7, 6)).toBe(true);
    expect(isStandardSet(7, 5)).toBe(true);
    expect(isStandardSet(6, 5)).toBe(false);
    expect(isStandardSet(10, 8)).toBe(false);
  });
});

describe("ratings preview", () => {
  const lineup: Lineup = [["1", "2"], ["3", "4"]];
  const ratings: Record<string, number> = { "1": 3.2, "2": 2.8, "3": 3.0, "4": 3.0 };
  const ratingOf = (id: string) => ratings[id] ?? null;

  it("matches the server calculation", () => {
    const sets = [{ team1Games: 6, team2Games: 3 }, { team1Games: 6, team2Games: 4 }];
    const preview = previewRatings(lineup, sets, ratingOf);
    const server = calculateRatings(
      {
        sets,
        team1: { player1: { playerId: 1, preMatchRating: 3.2 }, player2: { playerId: 2, preMatchRating: 2.8 } },
        team2: { player1: { playerId: 3, preMatchRating: 3.0 }, player2: { playerId: 4, preMatchRating: 3.0 } },
      },
      "v3",
    );
    expect(preview?.map((r) => r.post)).toEqual(server.ratings.map((r) => r.ratingPost));
  });

  it("returns null without ratings", () => {
    expect(previewRatings(lineup, [{ team1Games: 6, team2Games: 0 }], () => null)).toBeNull();
    expect(winProbability(lineup, () => null)).toBeNull();
  });

  it("gives even teams a 50% chance", () => {
    expect(winProbability(lineup, ratingOf)).toBeCloseTo(0.5, 5);
  });
});

describe("newMatchDefaults", () => {
  const known = new Set(["7", "9"]);

  it("prefers the single live event", () => {
    expect(newMatchDefaults({ eventId: "9" }, ["7"], known).eventId).toBe("7");
  });

  it("falls back to the last event, if it still exists", () => {
    expect(newMatchDefaults({ eventId: "9" }, [], known).eventId).toBe("9");
    expect(newMatchDefaults({ eventId: "3" }, [], known).eventId).toBe("");
    expect(newMatchDefaults({ eventId: "9" }, ["7", "9"], known).eventId).toBe("9");
  });

  it("defaults the type to duel and keeps the last venue", () => {
    expect(newMatchDefaults({}, [], known)).toEqual({ eventId: "", type: "duel", venue: "" });
    expect(newMatchDefaults({ type: "group", venue: "Padel 300" }, [], known)).toMatchObject({
      type: "group",
      venue: "Padel 300",
    });
    expect(newMatchDefaults({ type: "bogus" }, [], known).type).toBe("duel");
  });
});

it("todayLocal uses Manila time", () => {
  expect(todayLocal(new Date("2026-12-24T17:00:00Z"))).toBe("2026-12-25");
});
