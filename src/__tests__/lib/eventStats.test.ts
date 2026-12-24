import { describe, expect, it } from "vitest";
import { buildPlayerMatchIndex, type IndexedMatch, type TeamEntry } from "@/lib/matchIndex";
import { buildMatchRosters, eventStandings, summarizeEvents } from "@/lib/eventStats";
import { displayStatus, eventTypeLabel, formatDateRange } from "@/app/events/eventDisplay";

function m(id: number, over: Partial<IndexedMatch> = {}): IndexedMatch {
  return {
    match_id: id,
    date_local: "2026-11-10",
    time_local: "18:00:00",
    event_id: 1,
    type: "group",
    status: "completed",
    winner_team: 1,
    venue: null,
    ...over,
  };
}

function teams(id: number, t1: [number, number], t2: [number, number]): TeamEntry[] {
  return [
    { match_id: id, team_number: 1, player_1_id: t1[0], player_2_id: t1[1] },
    { match_id: id, team_number: 2, player_1_id: t2[0], player_2_id: t2[1] },
  ];
}

const matches: IndexedMatch[] = [
  m(1, { winner_team: 1 }),
  m(2, { winner_team: 2, date_local: "2026-11-12" }),
  m(3, { type: "finals", winner_team: 2, date_local: "2026-11-20" }),
  m(4, { status: "scheduled", winner_team: null, date_local: "2026-11-25" }),
  m(5, { status: "cancelled", winner_team: null }),
  m(6, { event_id: 2, winner_team: 1 }),
  m(7, { event_id: null }),
];

const rosters = buildMatchRosters(
  buildPlayerMatchIndex([
    ...teams(1, [1, 2], [3, 4]),
    ...teams(2, [1, 2], [3, 4]),
    ...teams(3, [1, 2], [3, 4]),
    ...teams(4, [1, 3], [2, 5]),
    ...teams(5, [6, 7], [8, 9]),
    ...teams(6, [1, 2], [3, 4]),
  ]),
);

describe("summarizeEvents", () => {
  const summary = summarizeEvents(matches, rosters);

  it("counts decided and scheduled matches, ignoring cancelled and event-less ones", () => {
    const s = summary.get(1)!;
    expect(s.matches).toBe(3);
    expect(s.scheduled).toBe(1);
    expect(s.firstDate).toBe("2026-11-10");
    expect(s.lastDate).toBe("2026-11-25");
    expect(summary.has(7)).toBe(false);
  });

  it("counts distinct players, excluding cancelled matches", () => {
    expect(summary.get(1)!.players).toBe(5);
  });

  it("works without rosters (players unknown)", () => {
    const s = summarizeEvents(matches, null).get(1)!;
    expect(s.players).toBe(0);
    expect(s.matches).toBe(3);
  });
});

describe("eventStandings", () => {
  it("ranks by wins, then win %, then played", () => {
    const rows = eventStandings(matches, rosters, 1);
    expect(rows.map((r) => [r.playerId, r.wins, r.losses])).toEqual([
      ["3", 2, 1],
      ["4", 2, 1],
      ["1", 1, 2],
      ["2", 1, 2],
    ]);
    expect(rows[0].winPct).toBeCloseTo(2 / 3);
  });

  it("only counts the requested event", () => {
    const rows = eventStandings(matches, rosters, 2);
    expect(rows.map((r) => [r.playerId, r.wins])).toEqual([
      ["1", 1],
      ["2", 1],
      ["3", 0],
      ["4", 0],
    ]);
  });
});

describe("displayStatus", () => {
  const today = "2026-12-24";
  it("uses the dates over a stale stored status", () => {
    expect(
      displayStatus({ status: "upcoming", start_date: "2026-10-17", end_date: "2026-12-11" }, today),
    ).toBe("completed");
    expect(
      displayStatus({ status: "upcoming", start_date: "2026-12-20", end_date: "2027-01-20" }, today),
    ).toBe("live");
    expect(
      displayStatus({ status: "upcoming", start_date: "2027-01-05", end_date: null }, today),
    ).toBe("upcoming");
  });

  it("trusts a stored completed, and the stored status without dates", () => {
    expect(
      displayStatus({ status: "completed", start_date: "2026-12-20", end_date: "2027-01-20" }, today),
    ).toBe("completed");
    expect(displayStatus({ status: "ongoing", start_date: null, end_date: null }, today)).toBe("live");
    expect(displayStatus({ status: "upcoming", start_date: null, end_date: null }, today)).toBe(
      "upcoming",
    );
  });
});

describe("event labels", () => {
  it("names known and unknown types", () => {
    expect(eventTypeLabel("league_season")).toBe("Season");
    expect(eventTypeLabel("mixed_cup")).toBe("Mixed Cup");
    expect(eventTypeLabel(null)).toBe("Event");
  });

  it("formats date ranges", () => {
    expect(formatDateRange(null, null)).toBe("Dates TBD");
    expect(formatDateRange("2026-07-19", null)).toBe("Jul 19, 2026");
    expect(formatDateRange("2025-03-03", "2025-03-20")).toBe("Mar 3 – 20, 2025");
    expect(formatDateRange("2026-10-17", "2026-12-11")).toBe("Oct 17 – Dec 11, 2026");
  });
});
