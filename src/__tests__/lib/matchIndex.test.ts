import { describe, expect, it } from "vitest";
import {
  buildPlayerMatchIndex,
  compareMatchesDesc,
  dayCounts,
  filterIndex,
  groupByDay,
  headToHead,
  monthCounts,
  monthRange,
  shiftMonth,
  upcoming,
  type IndexedMatch,
} from "@/lib/matchIndex";
import { parseDay, parseFilter, parseMonth, parseView } from "@/app/matches/matchParams";

function m(id: number, over: Partial<IndexedMatch> = {}): IndexedMatch {
  return {
    match_id: id,
    date_local: "2026-11-10",
    time_local: "18:00:00",
    event_id: 1,
    type: "group",
    status: "completed",
    winner_team: 1,
    venue: "Court A",
    venue_id: "court-a",
    ...over,
  };
}

// Players 1+2 vs 3+4 in match 10 (team 1 wins); 1+3 vs 2+4 in match 11 (team 2 wins).
const teams = buildPlayerMatchIndex([
  { match_id: 10, team_number: 1, player_1_id: 1, player_2_id: 2 },
  { match_id: 10, team_number: 2, player_1_id: 3, player_2_id: 4 },
  { match_id: 11, team_number: 1, player_1_id: 1, player_2_id: 3 },
  { match_id: 11, team_number: 2, player_1_id: 2, player_2_id: 4 },
]);

describe("compareMatchesDesc", () => {
  it("orders by date, time, event, id (desc), nulls last", () => {
    const rows = [
      m(1, { date_local: null }),
      m(2, { date_local: "2026-11-09" }),
      m(3, { time_local: "10:00:00" }),
      m(4),
      m(5, { time_local: null }),
      m(6, { event_id: 2 }),
    ];
    expect(rows.sort(compareMatchesDesc).map((r) => r.match_id)).toEqual([6, 4, 3, 5, 2, 1]);
  });
});

describe("filterIndex", () => {
  const rows = [m(10), m(11, { type: "duel", event_id: 2 }), m(12)];

  it("filters by event and type", () => {
    expect(filterIndex(rows, { event: 2, type: null, playerIds: [], venue: null }, null).map((r) => r.match_id)).toEqual([11]);
    expect(filterIndex(rows, { event: null, type: "group", playerIds: [], venue: null }, null).map((r) => r.match_id)).toEqual([12, 10]);
  });

  it("filters by venue id", () => {
    const withVenue = [...rows, m(13, { venue: "Court B", venue_id: "court-b" }), m(14, { venue: null, venue_id: null })];
    expect(filterIndex(withVenue, { event: null, type: null, playerIds: [], venue: "court-b" }, null).map((r) => r.match_id)).toEqual([13]);
    // A club and its sites, comma-separated.
    expect(filterIndex(withVenue, { event: null, type: null, playerIds: [], venue: "court-a,court-b" }, null).map((r) => r.match_id)).toContain(13);
    expect(filterIndex(withVenue, { event: null, type: null, playerIds: [], venue: "court-a,court-b" }, null).map((r) => r.match_id)).not.toContain(14);
  });

  it("requires every selected player", () => {
    expect(filterIndex(rows, { event: null, type: null, playerIds: ["1"], venue: null }, teams).map((r) => r.match_id)).toEqual([11, 10]);
    expect(filterIndex(rows, { event: null, type: null, playerIds: ["1", "4"], venue: null }, teams).map((r) => r.match_id)).toEqual([11, 10]);
    expect(filterIndex(rows, { event: null, type: null, playerIds: ["99"], venue: null }, teams)).toEqual([]);
  });
});

describe("groupByDay", () => {
  it("groups consecutive rows by date", () => {
    const groups = groupByDay([
      m(1, { date_local: "2026-11-10" }),
      m(2, { date_local: "2026-11-10" }),
      m(3, { date_local: "2026-11-09" }),
      m(4, { date_local: null }),
    ]);
    expect(groups.map((g) => [g.date, g.matches.length])).toEqual([
      ["2026-11-10", 2],
      ["2026-11-09", 1],
      [null, 1],
    ]);
  });
});

describe("month and day counts", () => {
  const rows = [
    m(1, { date_local: "2026-11-10" }),
    m(2, { date_local: "2026-11-10", status: "scheduled" }),
    m(3, { date_local: "2026-12-01" }),
    m(4, { date_local: null }),
  ];

  it("counts per month, skipping undated", () => {
    expect(Object.fromEntries(monthCounts(rows))).toEqual({ "2026-11": 2, "2026-12": 1 });
  });

  it("counts per day within one month", () => {
    expect(Object.fromEntries(dayCounts(rows, "2026-11"))).toEqual({
      "2026-11-10": { count: 2, scheduled: 1 },
    });
  });

  it("builds month ranges across years", () => {
    expect(monthRange("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
});

describe("upcoming", () => {
  it("keeps scheduled matches from today on, soonest first", () => {
    const rows = [
      m(1, { status: "scheduled", date_local: "2026-12-30" }),
      m(2, { status: "scheduled", date_local: "2026-12-25" }),
      m(3, { status: "scheduled", date_local: "2026-12-01" }), // stale
      m(4, { date_local: "2026-12-26" }), // completed
    ];
    expect(upcoming(rows, "2026-12-24").map((r) => r.match_id)).toEqual([2, 1]);
  });
});

describe("headToHead", () => {
  it("splits opposite-side and same-side records", () => {
    const rows = [m(10, { winner_team: 1 }), m(11, { winner_team: 2 })];
    // 1 vs 4: opposite both times. Match 10: 1 wins; match 11: 4 wins.
    expect(headToHead(rows, teams, "1", "4")).toEqual({ aWins: 1, bWins: 1, togetherWins: 0, togetherLosses: 0 });
    // 1 & 2: partners in 10 (won), opponents in 11 (2 won).
    expect(headToHead(rows, teams, "1", "2")).toEqual({ aWins: 0, bWins: 1, togetherWins: 1, togetherLosses: 0 });
  });

  it("ignores undecided matches", () => {
    const rows = [m(10, { status: "cancelled" }), m(11, { winner_team: null })];
    expect(headToHead(rows, teams, "1", "4")).toEqual({ aWins: 0, bWins: 0, togetherWins: 0, togetherLosses: 0 });
  });
});

describe("matchParams", () => {
  const p = (qs: string) => new URLSearchParams(qs);

  it("parses valid params and drops invalid ones", () => {
    expect(parseView(p(""))).toBe("calendar");
    expect(parseView(p("view=feed"))).toBe("feed");
    expect(parseView(p("view=nope"))).toBe("calendar");
    expect(parseFilter(p("event=3&type=duel&players=5,7,9&venue=play-mckinley"))).toEqual({
      event: 3,
      type: "duel",
      playerIds: ["5", "7"],
      venue: "play-mckinley",
    });
    expect(parseFilter(p("event=abc&type=bogus&players=x,5,5&venue=Bad Id"))).toEqual({
      event: null,
      type: null,
      playerIds: ["5"],
      venue: null,
    });
    expect(parseMonth(p("month=2026-11"))).toBe("2026-11");
    expect(parseMonth(p("month=2026-13"))).toBeNull();
    expect(parseDay(p("day=2026-11-08"))).toBe("2026-11-08");
    expect(parseDay(p("day=2026-11-8"))).toBeNull();
  });
});
