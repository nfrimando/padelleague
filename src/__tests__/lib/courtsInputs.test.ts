import { describe, it, expect } from "vitest";
import {
  assignCourtIds, parseCoordinates, parsePartialDate, partialDateText, slugify, validateCourts, validateVenueForm,
} from "@/lib/courts/inputs";

describe("parsePartialDate", () => {
  it("reads year, month, exact and no-later-than", () => {
    expect(parsePartialDate("2025")).toEqual({ date: "2025-01-01", precision: "Year" });
    expect(parsePartialDate("2025-7")).toEqual({ date: "2025-07-01", precision: "Month" });
    expect(parsePartialDate("2025-07-14")).toEqual({ date: "2025-07-14", precision: "Exact" });
    expect(parsePartialDate("by 2025-07-14")).toEqual({ date: "2025-07-14", precision: "No later than" });
    expect(parsePartialDate("  ")).toBeNull();
    expect(parsePartialDate("2025-02-30")).toBe("invalid");
    expect(parsePartialDate("July 2025")).toBe("invalid");
  });
  it("round-trips through partialDateText", () => {
    for (const t of ["2025", "2025-07", "2025-07-14", "by 2025-07-14"]) {
      const p = parsePartialDate(t);
      if (!p || p === "invalid") throw new Error(t);
      expect(partialDateText(p.date, p.precision)).toBe(t);
    }
  });
});

describe("parseCoordinates", () => {
  it("reads plain pairs and fixes swapped values", () => {
    expect(parseCoordinates("14.5534, 121.0496")).toEqual({ latitude: 14.5534, longitude: 121.0496 });
    expect(parseCoordinates("121.0496 14.5534")).toEqual({ latitude: 14.5534, longitude: 121.0496 });
  });
  it("prefers a place pin over the map centre", () => {
    const url = "https://www.google.com/maps/place/Play+Padel/@14.58,121.05,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d14.5812345!4d121.0567891";
    expect(parseCoordinates(url)).toEqual({ latitude: 14.581235, longitude: 121.056789 });
    expect(parseCoordinates("https://maps.google.com/?q=10.3157,123.8854")).toEqual({ latitude: 10.3157, longitude: 123.8854 });
    expect(parseCoordinates("https://www.google.com/maps/@9.6,123.8,15z")).toEqual({ latitude: 9.6, longitude: 123.8 });
  });
  it("rejects places outside the Philippines and junk", () => {
    expect(parseCoordinates("51.5, -0.12")).toBe("invalid");
    expect(parseCoordinates("https://maps.app.goo.gl/abc")).toBe("invalid");
    expect(parseCoordinates("")).toBeNull();
  });
});

describe("validateVenueForm", () => {
  it("maps form text to columns, only for keys present", () => {
    const r = validateVenueForm({ status: "Open", opened: "2025-07", location: "14.5, 121", aliases: "A\nB\nA\n" });
    expect(r).toEqual({
      ok: true,
      value: {
        status: "Open", opened_on: "2025-07-01", opened_precision: "Month",
        latitude: 14.5, longitude: 121, aliases: ["A", "B"],
      },
    });
  });
  it("clears values with empty text and reports bad input", () => {
    expect(validateVenueForm({ opened: "", city: "" })).toEqual({ ok: true, value: { opened_on: null, opened_precision: null, city: null } });
    const bad = validateVenueForm({ status: "Gone", booking_url: "playtomic", access: "VIP" }, { requireName: true });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(["access", "booking_url", "name", "status"]);
  });
});

describe("courts", () => {
  it("validates and assigns free ids", () => {
    const r = validateCourts([{ court_id: "x-1", surface_color: "Blue", color_basis: "From photo" }, { cover: "Indoor" }, {}]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value[1].status).toBe("Open");
      expect(assignCourtIds("x", r.value, ["x-2"])).toEqual(["x-1", "x-3", "x-4"]);
    }
    expect(validateCourts([{ color_basis: "From photo" }]).ok).toBe(false);
  });
  it("slugifies names", () => {
    expect(slugify("Padel & Palms — Siargao!")).toBe("padel-and-palms-siargao");
  });
});

import { validateSubmission } from "@/lib/courts/submission";
import { ratingBuckets, summarize, validateReview } from "@/lib/courts/community";

describe("structured suggestions", () => {
  const base = { venue_id: "acc", change_type: "Other" };
  it("lets signed-in callers send proposed fields instead of details", () => {
    const r = validateSubmission({ ...base, proposed: { location: "14.5, 121.0", notes: "x", status: "Open" } }, { allowProposed: true });
    expect(r.ok && r.value.proposed).toEqual({ location: "14.5, 121.0", status: "Open" });
    expect(r.ok && r.value.details).toBeNull();
  });
  it("ignores proposed for anonymous callers and validates values", () => {
    expect(validateSubmission({ ...base, proposed: { status: "Open" } }).ok).toBe(false);
    const bad = validateSubmission({ ...base, proposed: { opened: "soon" } }, { allowProposed: true });
    expect(bad.ok).toBe(false);
  });
});

describe("reviews", () => {
  it("validates rating and text", () => {
    expect(validateReview({ rating: 4, body: "  Nice  " })).toEqual({ ok: true, value: { rating: 4, body: "Nice", author_name: null } });
    expect(validateReview({ rating: 0 }).ok).toBe(false);
    expect(validateReview({ rating: 3, body: "x".repeat(1001) }).ok).toBe(false);
  });
  it("summarizes", () => {
    const rs = [{ rating: 5 }, { rating: 4 }, { rating: 5 }];
    expect(summarize(rs)).toEqual({ count: 3, average: 4.67 });
    expect(ratingBuckets(rs)).toEqual([2, 1, 0, 0, 0]);
    expect(summarize([])).toBeNull();
  });
});
