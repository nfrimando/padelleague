import { describe, expect, it } from "vitest";
import { courtsFollowingVenue } from "@/lib/courts/inputs";

const courts = (...statuses: string[]) => statuses.map((status) => ({ status }));
const moves = (from: string, to: string, list: { status: string }[]) => Object.fromEntries(courtsFollowingVenue(from, to, list));

describe("courtsFollowingVenue", () => {
  it("closing a club closes every court still standing", () => {
    expect(moves("Open", "Closed", courts("Open", "Temporarily closed", "Closed", "Unconfirmed"))).toEqual({
      0: "Closed", 1: "Closed", 3: "Closed",
    });
  });

  it("other changes move only the courts that matched the old status", () => {
    expect(moves("Closed", "Open", courts("Closed", "Closed"))).toEqual({ 0: "Open", 1: "Open" });
    expect(moves("Unconfirmed", "Open", courts("Unconfirmed", "Planned"))).toEqual({ 0: "Open" });
    expect(moves("Open", "Temporarily closed", courts("Open", "Closed"))).toEqual({ 0: "Temporarily closed" });
  });

  it("does nothing when the status is the same or unknown", () => {
    expect(moves("Open", "Open", courts("Closed"))).toEqual({});
    expect(moves("Open", "Gone", courts("Open"))).toEqual({});
    expect(moves("Open", "Closed", [])).toEqual({});
  });
});
