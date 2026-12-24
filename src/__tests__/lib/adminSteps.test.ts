import { describe, expect, it } from "vitest";
import { firstStep, nextStep, type Step } from "@/components/admin/steps";
import { venueSteps, venueTodos } from "@/components/admin/courts/venueChecklist";
import type { AdminVenue, CourtsAdminData } from "@/components/admin/courts/api";
import { squareCrop } from "@/lib/shrinkPhoto";
import { photoFocus } from "@/lib/courts/photos";

const steps = (...defs: Array<[string, Step["status"], boolean?]>): Step[] =>
  defs.map(([key, status, hidden]) => ({ key, label: key, status, hidden }));

describe("admin checklist steps", () => {
  it("opens on the first to-do, else the first step", () => {
    expect(firstStep(steps(["a", "done"], ["b", "todo"], ["c", "todo"]))).toBe("b");
    expect(firstStep(steps(["a", "done"], ["b", "optional"]))).toBe("a");
    expect(firstStep(steps(["a", "todo", true], ["b", "done"]))).toBe("b");
  });

  it("honours a preferred step only when it's visible", () => {
    const s = steps(["a", "todo"], ["b", "done"], ["c", "done", true]);
    expect(firstStep(s, "b")).toBe("b");
    expect(firstStep(s, "c")).toBe("a");
  });

  it("next goes to the next to-do, wrapping round, else the next step", () => {
    const s = steps(["a", "todo"], ["b", "done"], ["c", "optional"], ["d", "todo"]);
    expect(nextStep(s, "a")?.key).toBe("d");
    expect(nextStep(s, "d")?.key).toBe("a");
    const allDone = steps(["a", "done"], ["b", "done"], ["c", "optional"]);
    expect(nextStep(allDone, "a")?.key).toBe("b");
    expect(nextStep(allDone, "c")).toBeNull();
  });

  it("skips hidden steps", () => {
    const s = steps(["a", "done"], ["b", "todo", true], ["c", "todo"]);
    expect(nextStep(s, "a")?.key).toBe("c");
  });
});

function venue(over: Partial<AdminVenue> = {}): AdminVenue {
  return {
    venue_id: "club", name: "Club", status: "Open", city: null, province: null, region: null, confidence: null,
    opened_on: null, opened_precision: null, closed_on: null, closed_precision: null, venue_type: null, access: null,
    operator: null, aliases: [], booking_url: null, latitude: null, longitude: null, google_place_id: null,
    last_checked: null, source_1: null, source_2: null, notes: null, updated_at: "", parent_venue_id: null, site_label: null,
    ...over,
  };
}

function data(over: Partial<CourtsAdminData> = {}): CourtsAdminData {
  return { venues: [], courts: [], history: [], submissions: [], photos: [], reviews: [], unlinkedLabels: [], ...over };
}

const court = (color: string | null, cover: string | null) => ({
  court_id: "club-1", venue_id: "club", court_label: "Court 1", surface_color: color, color_basis: null, cover,
  glass: null, status: "Open", added_on: null, added_precision: null, removed_on: null, removed_precision: null, notes: null,
}) as CourtsAdminData["courts"][number];

const photo = (is_cover: boolean) => ({
  id: 1, venue_id: "club", storage_path: "club/x.webp", width: 10, height: 10, caption: null, credit_name: null,
  status: "approved", is_cover, created_at: "",
}) as CourtsAdminData["photos"][number];

describe("venue checklist", () => {
  it("a bare venue needs basics, location, a photo and courts", () => {
    expect(venueTodos(venue(), data())).toEqual(["basics", "location", "photos", "courts"]);
  });

  it("a complete venue needs nothing", () => {
    const v = venue({ venue_type: "Club", access: "Public", city: "Taguig", latitude: 14.5, longitude: 121 });
    expect(venueTodos(v, data({ courts: [court("Blue", "Indoor")], photos: [photo(true)] }))).toEqual([]);
  });

  it("access Unknown still counts as missing", () => {
    const v = venue({ venue_type: "Club", access: "Unknown" });
    expect(venueSteps(v, data()).find((s) => s.key === "basics")?.status).toBe("todo");
  });

  it("courts without colour or cover are flagged", () => {
    const s = venueSteps(venue(), data({ courts: [court("Blue", null)] })).find((x) => x.key === "courts");
    expect(s?.status).toBe("todo");
    expect(s?.note).toMatch(/missing on 1/);
  });

  it("photos without a cover are still to do; sites have no photo step", () => {
    expect(venueSteps(venue(), data({ photos: [photo(false)] })).find((s) => s.key === "photos")?.status).toBe("todo");
    const site = venue({ parent_venue_id: "other" });
    expect(venueSteps(site, data()).find((s) => s.key === "photos")?.hidden).toBe(true);
    expect(venueTodos(site, data())).not.toContain("photos");
  });
});

describe("photo focus", () => {
  it("square crop follows object-position maths", () => {
    expect(squareCrop(1600, 900, { x: 50, y: 50 })).toEqual({ sx: 350, sy: 0, sw: 900, sh: 900 });
    expect(squareCrop(1600, 900, { x: 0, y: 50 })).toEqual({ sx: 0, sy: 0, sw: 900, sh: 900 });
    expect(squareCrop(1600, 900, { x: 100, y: 50 })).toEqual({ sx: 700, sy: 0, sw: 900, sh: 900 });
    expect(squareCrop(600, 1000, { x: 50, y: 30 })).toEqual({ sx: 0, sy: 120, sw: 600, sh: 600 });
    expect(squareCrop(600, 1000, { x: 50, y: 150 })).toEqual({ sx: 0, sy: 400, sw: 600, sh: 600 });
  });

  it("photoFocus defaults to centre and clamps", () => {
    expect(photoFocus(undefined, undefined)).toBe("50% 50%");
    expect(photoFocus(20, 80)).toBe("20% 80%");
    expect(photoFocus(-5, 140)).toBe("0% 100%");
  });
});
