import { describe, it, expect } from "vitest";
import { assembleVenues, computeTotals } from "@/lib/courts/assemble";
import { parseCourtsFilter, venueMatches } from "@/lib/courts/explore";
import type { CourtRow, VenueRow } from "@/lib/courts/types";
import {
  courtCount, describeCourts, describeVenueChange, findDuplicates, mailtoChange, pickCommunityFields,
  validateCommunityEdit, validateNewClub,
} from "@/lib/courts/wiki";

const MAPS = "https://www.google.com/maps/place/X/@14.5,121.0,17z/data=!3d14.5534!4d121.0496";

describe("validateNewClub", () => {
  it("needs only a name and a location", () => {
    const r = validateNewClub({ name: "  Iloilo Padel  ", location: MAPS });
    expect(r.ok && r.value).toMatchObject({ name: "Iloilo Padel", latitude: 14.5534, longitude: 121.0496, status: "Open", access: "Unknown" });
  });
  it("refuses a missing name or location", () => {
    const r = validateNewClub({ name: "", location: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["location", "name"]);
  });
  it("refuses a location outside the Philippines", () => {
    expect(validateNewClub({ name: "X", location: "51.5, -0.12" }).ok).toBe(false);
  });
  it("keeps optional fields and ignores empty ones", () => {
    const r = validateNewClub({ name: "X", location: "14.5, 121", venue_type: "Resort", city: "", opened: "2025-07" });
    expect(r.ok && r.value).toMatchObject({ venue_type: "Resort", opened_on: "2025-07-01", opened_precision: "Month" });
    expect(r.ok && "city" in r.value).toBe(false);
  });
  it("drops fields the community may not set", () => {
    const r = validateNewClub({ name: "X", location: "14.5, 121", notes: "hi", parent_venue_id: "a", source_1: "x", booking_url: "https://x" });
    expect(r.ok && r.value).not.toHaveProperty("notes");
    expect(r.ok && r.value).not.toHaveProperty("parent_venue_id");
    expect(r.ok && r.value).not.toHaveProperty("booking_url");
  });
});

describe("community edits", () => {
  it("whitelists fields", () => {
    expect(pickCommunityFields({ name: "A", notes: "x", verified_at: "now", status: "Closed", city: 3 })).toEqual({ name: "A", status: "Closed" });
  });
  it("can't clear the name", () => {
    expect(validateCommunityEdit({ name: " " }).ok).toBe(false);
    expect(validateCommunityEdit({ city: "" }).ok).toBe(true);
  });
  it("clamps the court count", () => {
    expect(courtCount("3")).toBe(3);
    expect(courtCount(-1)).toBe(0);
    expect(courtCount(999)).toBe(40);
    expect(courtCount("abc")).toBe(0);
  });
  it("builds a mailto for verified clubs", () => {
    const m = mailtoChange({ name: "A & B", venue_id: "a-b" });
    expect(m).toMatch(/^mailto:/);
    expect(decodeURIComponent(m)).toContain("Change to A & B (verified club)");
  });
});

describe("findDuplicates", () => {
  const clubs = [
    { venue_id: "play-bgc", name: "Play Padel BGC", pins: [{ latitude: 14.55, longitude: 121.05 }] },
    { venue_id: "iloilo", name: "Iloilo Padel Club", pins: [{ latitude: 10.7, longitude: 122.56 }] },
    { venue_id: "none", name: "Nowhere Padel", pins: [] },
  ];
  it("ignores generic words like padel and club", () => {
    expect(findDuplicates("Cebu Padel Club", null, clubs)).toEqual([]);
  });
  it("matches a distinctive word", () => {
    expect(findDuplicates("Iloilo Padel Center", null, clubs).map((d) => d.venue_id)).toEqual(["iloilo"]);
  });
  it("matches a pin nearby whatever the name", () => {
    const d = findDuplicates("Something else", { latitude: 14.5505, longitude: 121.0505 }, clubs);
    expect(d[0]).toMatchObject({ venue_id: "play-bgc", reason: "nearby" });
  });
});

describe("revision descriptions", () => {
  it("folds coordinates and dates", () => {
    const rows = describeVenueChange(
      { latitude: 14.1, longitude: 121.1, opened_on: null, opened_precision: null, city: "A" },
      { latitude: 14.2, longitude: 121.2, opened_on: "2025-07-01", opened_precision: "Month", city: null },
    );
    expect(rows).toEqual([["Location", "14.1, 121.1", "14.2, 121.2"], ["Opened", "", "2025-07"], ["City", "A", ""]]);
  });
  it("summarises courts", () => {
    expect(describeCourts([])).toBe("No courts");
    expect(describeCourts([{ court_label: "Court 1", surface_color: "Blue", cover: "Indoor", status: "Open" }])).toBe("1 court: Court 1 (Blue, Indoor)");
  });
});

const venue = (o: Partial<VenueRow>): VenueRow => ({
  venue_id: "v", name: "V", status: "Open", city: null, province: null, region: "NCR",
  opened_on: null, opened_precision: null, closed_on: null, closed_precision: null,
  venue_type: null, access: null, operator: null, aliases: null, booking_url: null,
  latitude: null, longitude: null, google_place_id: null, last_checked: null,
  source_1: null, source_2: null, parent_venue_id: null, site_label: null, ...o,
});
const court = (o: Partial<CourtRow>): CourtRow => ({
  court_id: "c", venue_id: "v", court_label: null, surface_color: null, color_basis: null,
  cover: null, glass: null, status: "Open", added_on: null, added_precision: null,
  removed_on: null, removed_precision: null, ...o,
});

describe("computeTotals for the stats strip", () => {
  const venues = assembleVenues(
    [
      venue({ venue_id: "a", name: "A", venue_type: "Club", verified_at: "2026-12-24T00:00:00Z" }),
      venue({ venue_id: "a2", name: "A Two", venue_type: "Club", parent_venue_id: "a" }),
      venue({ venue_id: "b", name: "B", venue_type: "Private club" }),
      venue({ venue_id: "c", name: "C", venue_type: "Resort" }),
      venue({ venue_id: "d", name: "D" }),
    ],
    [court({ court_id: "a-1", venue_id: "a" }), court({ court_id: "a2-1", venue_id: "a2" }), court({ court_id: "c-1", venue_id: "c" })],
    [],
    [],
  );
  it("counts venues, sites, types, verified and venues without courts", () => {
    const t = computeTotals(venues);
    expect(t).toMatchObject({ venues: 4, locations: 5, verified: 1, venuesWithoutCourts: 2, courtsRecorded: 3 });
    expect(t.venuesByType).toEqual({ Club: 2, Resort: 1, "": 1 });
  });
  it("filters by verified", () => {
    const only = (q: string) => venues.filter((v) => venueMatches(v, parseCourtsFilter(new URLSearchParams(q)))).map((v) => v.venue_id);
    expect(only("verified=1")).toEqual(["a"]);
    expect(only("verified=0").sort()).toEqual(["b", "c", "d"]);
    expect(only("verified=junk").length).toBe(4);
  });
});
