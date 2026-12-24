import { describe, expect, it } from "vitest";
import { rankSuggestedRaters } from "@/lib/assessment/suggest";
import type { TeamEntry } from "@/lib/matchIndex";

const today = new Date("2026-12-24T00:00:00Z");

/** One match: subject 1 + partner vs two opponents. */
function match(id: number, partner: number, opp: [number, number]): TeamEntry[] {
  return [
    { match_id: id, team_number: 1, player_1_id: 1, player_2_id: partner },
    { match_id: id, team_number: 2, player_1_id: opp[0], player_2_id: String(opp[1]) },
  ];
}

describe("rankSuggestedRaters", () => {
  it("counts partners and opponents, most shared first", () => {
    const teams = [...match(1, 2, [3, 4]), ...match(2, 2, [3, 5]), ...match(3, 6, [7, 8])];
    const dates = new Map([
      [1, "2026-12-01"],
      [2, "2026-12-10"],
      [3, "2026-11-01"],
    ]);
    const out = rankSuggestedRaters(1, teams, dates, { today });
    expect(out[0]).toEqual({ player_id: 2, with: 2, against: 0, last_played: "2026-12-10" });
    expect(out[1]).toEqual({ player_id: 3, with: 0, against: 2, last_played: "2026-12-10" });
    // Ties broken by the most recent shared match.
    expect(out.slice(2, 4).map((r) => r.player_id)).toEqual([5, 4]);
    expect(out.map((r) => r.player_id)).not.toContain(1);
  });

  it("excludes current raters and respects the limit", () => {
    const teams = [...match(1, 2, [3, 4]), ...match(2, 5, [6, 7])];
    const dates = new Map([
      [1, "2026-12-01"],
      [2, "2026-12-02"],
    ]);
    const out = rankSuggestedRaters(1, teams, dates, { today, exclude: [2, 3], limit: 2 });
    expect(out).toHaveLength(2);
    expect(out.map((r) => r.player_id)).not.toContain(2);
    expect(out.map((r) => r.player_id)).not.toContain(3);
  });

  it("uses the last 180 days when enough players qualify", () => {
    const teams = [...match(1, 2, [3, 4]), ...match(2, 5, [6, 7]), ...match(3, 8, [9, 10])];
    const dates = new Map<number, string | null>([
      [1, "2026-12-01"],
      [2, "2026-12-02"],
      [3, "2025-01-01"],
    ]);
    const ids = rankSuggestedRaters(1, teams, dates, { today }).map((r) => r.player_id);
    expect(ids).toHaveLength(6);
    expect(ids).not.toContain(8);
  });

  it("falls back to every shared match when the window is thin", () => {
    const teams = [...match(1, 2, [3, 4]), ...match(2, 5, [6, 7])];
    const dates = new Map<number, string | null>([
      [1, "2026-12-01"],
      [2, null],
    ]);
    const ids = rankSuggestedRaters(1, teams, dates, { today }).map((r) => r.player_id);
    expect(ids.sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it("ignores matches the subject wasn't in", () => {
    const teams: TeamEntry[] = [
      { match_id: 9, team_number: 1, player_1_id: 2, player_2_id: 3 },
      { match_id: 9, team_number: 2, player_1_id: 4, player_2_id: 5 },
    ];
    expect(rankSuggestedRaters(1, teams, new Map([[9, "2026-12-01"]]), { today })).toEqual([]);
  });
});
