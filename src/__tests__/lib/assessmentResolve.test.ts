import { describe, expect, it } from "vitest";
import { averageRating, parseRating, planResolution, submittedRatings } from "@/lib/assessment/resolve";

describe("submittedRatings / averageRating", () => {
  it("ignores missing and invalid values", () => {
    expect(submittedRatings([3, null, undefined, "4", "", -1, Number.NaN])).toEqual([3, 4]);
  });
  it("averages to 2 decimals", () => {
    expect(averageRating([3, 3.5, 3.25])).toBe(3.25);
    expect(averageRating([3.333, 3.334])).toBe(3.33);
    expect(averageRating([null])).toBeNull();
  });
});

describe("parseRating", () => {
  it("accepts 0–10 and rounds", () => {
    expect(parseRating("3.456")).toBe(3.46);
    expect(parseRating(0)).toBe(0);
  });
  it("rejects blank and out of range", () => {
    expect(parseRating("")).toBeNull();
    expect(parseRating("abc")).toBeNull();
    expect(parseRating(11)).toBeNull();
    expect(parseRating(-1)).toBeNull();
  });
});

describe("planResolution: applicant", () => {
  it("needs 3 ratings without an override", () => {
    const plan = planResolution({ kind: "applicant", ratings: [3, 3.5, null] });
    expect(plan.ok).toBe(false);
  });
  it("approves at the average", () => {
    expect(planResolution({ kind: "applicant", ratings: [3, 3.5, 4] })).toEqual({
      ok: true,
      outcome: "approved",
      rating: 3.5,
      average: 3.5,
      count: 3,
    });
  });
  it("an override skips the minimum", () => {
    const plan = planResolution({ kind: "applicant", ratings: [], override: 2.75 });
    expect(plan).toMatchObject({ ok: true, outcome: "approved", rating: 2.75, average: null, count: 0 });
  });
});

describe("planResolution: recalibration", () => {
  it("retained keeps the rating", () => {
    expect(planResolution({ kind: "recalibration", ratings: [3], decision: "retained" })).toMatchObject({
      ok: true,
      outcome: "retained",
      rating: null,
      average: 3,
    });
  });
  it("updated uses the average, or the override", () => {
    expect(planResolution({ kind: "recalibration", ratings: [3, 4], decision: "updated" })).toMatchObject({
      outcome: "updated",
      rating: 3.5,
    });
    expect(
      planResolution({ kind: "recalibration", ratings: [3, 4], decision: "updated", override: 3.1 }),
    ).toMatchObject({ outcome: "updated", rating: 3.1, average: 3.5 });
  });
  it("updated with no ratings and no override fails", () => {
    expect(planResolution({ kind: "recalibration", ratings: [], decision: "updated" }).ok).toBe(false);
  });
  it("needs a decision", () => {
    expect(planResolution({ kind: "recalibration", ratings: [3] }).ok).toBe(false);
  });
});
