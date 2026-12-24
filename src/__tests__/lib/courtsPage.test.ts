import { describe, it, expect } from "vitest";
import { formatPartialDate } from "@/lib/courts/dates";
import { assembleVenues, computeAsOf, computeTotals } from "@/lib/courts/assemble";
import { validateSubmission, escapeHtml } from "@/lib/courts/submission";
import type { CourtRow, VenueRow } from "@/lib/courts/types";

describe("formatPartialDate", () => {
  it("never shows more precision than stored", () => {
    expect(formatPartialDate("2022-01-01", "Year")).toBe("2022");
    expect(formatPartialDate("2025-07-01", "Month")).toBe("Jul 2025");
    expect(formatPartialDate("2023-10-13", "Exact")).toBe("13 Oct 2023");
    expect(formatPartialDate("2025-05-14", "No later than")).toBe("by 14 May 2025");
  });
  it("returns null when unknown", () => {
    expect(formatPartialDate(null, "Year")).toBeNull();
    expect(formatPartialDate("2022-01-01", null)).toBeNull();
  });
});

const venue = (o: Partial<VenueRow>): VenueRow => ({
  venue_id: "v", name: "V", status: "Open", city: null, province: null, region: "NCR",
  opened_on: null, opened_precision: null, closed_on: null, closed_precision: null,
  venue_type: null, access: null, operator: null, aliases: null, booking_url: null,
  latitude: null, longitude: null, google_place_id: null, last_checked: "2026-12-01",
  source_1: null, source_2: null, parent_venue_id: null, site_label: null, ...o,
});
const court = (o: Partial<CourtRow>): CourtRow => ({
  court_id: "c", venue_id: "v", court_label: null, surface_color: null, color_basis: null,
  cover: null, glass: null, status: "Open", added_on: null, added_precision: null,
  removed_on: null, removed_precision: null, ...o,
});

describe("assembleVenues / computeTotals", () => {
  const venues = assembleVenues(
    [
      venue({ venue_id: "a", name: "A", last_checked: "2026-12-23" }),
      venue({ venue_id: "b", name: "B", status: "Closed", region: "Central Visayas", latitude: 10.3, longitude: 123.9 }),
      venue({ venue_id: "c", name: "C", status: "Unconfirmed", region: null }),
    ],
    [
      court({ court_id: "a-1", venue_id: "a", surface_color: "Green" }),
      court({ court_id: "a-2", venue_id: "a", surface_color: "Green" }),
      court({ court_id: "a-3", venue_id: "a", surface_color: "Blue" }),
      court({ court_id: "a-4", venue_id: "a" }),
      court({ court_id: "b-1", venue_id: "b", status: "Closed" }),
    ],
    [{ id: 1, venue_id: "a", name: "A", used_from: null, used_from_precision: null, used_until: null, used_until_precision: null, source: null },
     { id: 2, venue_id: "a", name: "Old A", used_from: "2024-01-01", used_from_precision: "Year", used_until: null, used_until_precision: null, source: null }],
    [],
  );

  it("calculates counts and colour shares (unknown last)", () => {
    const a = venues.find((v) => v.venue_id === "a")!;
    expect(a.courtsRecorded).toBe(4);
    expect(a.courtsOpen).toBe(4);
    expect(a.colors).toEqual([{ color: "Green", count: 2 }, { color: "Blue", count: 1 }, { color: null, count: 1 }]);
    expect(a.pastNames.map((n) => n.name)).toEqual(["Old A"]); // current name excluded
    expect(a.hasLocation).toBe(false);
  });

  it("orders Open first, Closed last", () => {
    expect(venues.map((v) => v.venue_id)).toEqual(["a", "c", "b"]);
  });

  it("totals come from the data", () => {
    const t = computeTotals(venues);
    expect(t).toMatchObject({ venues: 3, courtsRecorded: 5, courtsOpen: 4, regions: 2, withLocation: 1 });
    expect(t.venuesByStatus).toMatchObject({ Open: 1, Unconfirmed: 1, Closed: 1 });
    expect(computeAsOf(venues)).toBe("2026-12-23");
  });
});

describe("validateSubmission", () => {
  const ok = { venue_id: "uzu", change_type: "Dates", details: "Opened in 2024 per the owner." };
  it("accepts a valid edit and drops new_venue_name", () => {
    const r = validateSubmission({ ...ok, new_venue_name: "ignored" });
    expect(r.ok && r.value).toMatchObject({ venue_id: "uzu", new_venue_name: null, change_type: "Dates" });
  });
  it("requires a name for a new venue and drops venue_id", () => {
    expect(validateSubmission({ change_type: "New venue", details: "Two courts in Iloilo City." }).ok).toBe(false);
    const r = validateSubmission({ change_type: "New venue", venue_id: "uzu", new_venue_name: "X Club", details: "Two courts in Iloilo City." });
    expect(r.ok && r.value).toMatchObject({ venue_id: null, new_venue_name: "X Club" });
  });
  it("rejects bad input", () => {
    const r = validateSubmission({ venue_id: "../x", change_type: "Approve", details: "short", source_url: "javascript:alert(1)" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["change_type", "details", "source_url", "venue_id"]);
  });
  it("never accepts review_status from the client", () => {
    const r = validateSubmission({ ...ok, review_status: "Approved" });
    expect(r.ok && "review_status" in r.value).toBe(false);
  });
});

describe("escapeHtml", () => {
  it("escapes markup in public input before it goes into the email", () => {
    expect(escapeHtml(`<img src=x onerror="a">&'`)).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
  });
});
