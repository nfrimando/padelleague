import { describe, it, expect } from "vitest";
import { assembleVenues } from "@/lib/courts/assemble";
import {
  accessBadge, activeCourtsFilterCount, parseCourtsFilter, parseCourtsSort, sortVenues, venueMatches,
} from "@/lib/courts/explore";
import { playerVenueRecords } from "@/lib/courts/passport";
import { buildPlayerMatchIndex, type IndexedMatch } from "@/lib/matchIndex";
import type { VenueLeague, VenueRow } from "@/lib/courts/types";

const row = (o: Partial<VenueRow>): VenueRow => ({
  venue_id: "v", name: "V", status: "Open", city: null, province: null, region: "NCR",
  opened_on: null, opened_precision: null, closed_on: null, closed_precision: null,
  venue_type: null, access: null, operator: null, aliases: null, booking_url: null,
  latitude: null, longitude: null, google_place_id: null, last_checked: null,
  source_1: null, source_2: null, ...o,
});
const league = (matches: number): VenueLeague => ({
  matches, upcoming: 0, firstMatch: null, lastMatch: null, players: 0, sets: 0, games: 0, bagels: 0,
});
const p = (qs: string) => new URLSearchParams(qs);

const venues = assembleVenues(
  [
    row({ venue_id: "alpha", name: "Alpha Club", city: "Makati" }),
    row({ venue_id: "bravo", name: "Bravo Padel", city: "Cebu", region: "Central Visayas", aliases: ["The B"] }),
    row({ venue_id: "closed", name: "Aardvark", status: "Closed" }),
    row({ venue_id: "zulu", name: "Zulu", status: "Unconfirmed" }),
  ],
  [
    { court_id: "b-1", venue_id: "bravo", court_label: null, surface_color: "Blue", color_basis: null, cover: "Indoor", glass: null, status: "Open", added_on: null, added_precision: null, removed_on: null, removed_precision: null },
    { court_id: "b-2", venue_id: "bravo", court_label: null, surface_color: "Blue", color_basis: null, cover: "Indoor", glass: null, status: "Open", added_on: null, added_precision: null, removed_on: null, removed_precision: null },
  ],
  [],
  [],
  new Map([["alpha", league(300)], ["zulu", league(4)], ["closed", league(900)]]),
);

describe("sortVenues", () => {
  it("league: most league matches first, closed always last", () => {
    expect(sortVenues(venues, "league").map((v) => v.venue_id)).toEqual(["alpha", "zulu", "bravo", "closed"]);
  });
  it("top rated needs 2+ reviews", () => {
    const rated = venues.map((v) =>
      v.venue_id === "zulu" ? { ...v, rating: { count: 3, average: 4.7 } } : v.venue_id === "bravo" ? { ...v, rating: { count: 1, average: 5 } } : v,
    );
    // bravo has 1 review: not ranked by score, but ahead of unreviewed venues.
    expect(sortVenues(rated, "rated").map((v) => v.venue_id)).toEqual(["zulu", "bravo", "alpha", "closed"]);
  });
  it("courts and name", () => {
    expect(sortVenues(venues, "courts")[0].venue_id).toBe("bravo");
    expect(sortVenues(venues, "name").map((v) => v.venue_id)).toEqual(["alpha", "bravo", "zulu", "closed"]);
  });
  it("parses the sort param with a default", () => {
    expect(parseCourtsSort(p("sort=courts"))).toBe("courts");
    expect(parseCourtsSort(p("sort=bogus"))).toBe("league");
  });
});

describe("venueMatches", () => {
  it("searches names, aliases and places", () => {
    const f = (q: string) => venues.filter((v) => venueMatches(v, { ...parseCourtsFilter(p("")), q })).map((v) => v.venue_id);
    expect(f("the b")).toEqual(["bravo"]);
    expect(f("makati")).toEqual(["alpha"]);
  });
  it("filters by cover and colour; counts panel filters only", () => {
    const f = parseCourtsFilter(p("cover=Indoor&color=Blue&q=x"));
    expect(venues.filter((v) => venueMatches(v, { ...f, q: "" })).map((v) => v.venue_id)).toEqual(["bravo"]);
    expect(activeCourtsFilterCount(f)).toBe(2);
  });
});

describe("accessBadge", () => {
  it("flags private and members-only courts", () => {
    expect(accessBadge("Private")).toBe("Private");
    expect(accessBadge("Members")).toBe("Members only");
    expect(accessBadge("Public")).toBeNull();
    expect(accessBadge(null)).toBeNull();
  });
});

describe("playerVenueRecords", () => {
  const m = (id: number, venue_id: string | null, winner: number | null, status: IndexedMatch["status"] = "completed"): IndexedMatch => ({
    match_id: id, date_local: `2026-01-${String(id).padStart(2, "0")}`, time_local: null, event_id: 1, type: "group",
    status, winner_team: winner, venue: null, venue_id,
  });
  const idx = buildPlayerMatchIndex([
    { match_id: 1, team_number: 1, player_1_id: 7, player_2_id: 8 },
    { match_id: 2, team_number: 2, player_1_id: 7, player_2_id: 9 },
    { match_id: 3, team_number: 1, player_1_id: 7, player_2_id: 8 },
    { match_id: 4, team_number: 1, player_1_id: 7, player_2_id: 8 },
    { match_id: 5, team_number: 1, player_1_id: 7, player_2_id: 8 },
  ]);
  it("counts completed matches per venue with W–L", () => {
    const r = playerVenueRecords("7", [m(1, "a", 1), m(2, "a", 1), m(3, "b", 1), m(4, null, 1), m(5, "a", null, "scheduled")], idx);
    expect(r).toEqual([
      { venueId: "a", matches: 2, wins: 1, losses: 1, lastMatch: "2026-01-02" },
      { venueId: "b", matches: 1, wins: 1, losses: 0, lastMatch: "2026-01-03" },
    ]);
    expect(playerVenueRecords("99", [m(1, "a", 1)], idx)).toEqual([]);
  });
});
