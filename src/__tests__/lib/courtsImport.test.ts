import { describe, it, expect } from "vitest";
// @ts-expect-error -- plain .mjs script module, no type declarations
import { parsePartialDate, transformWorkbook, SHEETS } from "../../../scripts/courts/lib/transform.mjs";

const s = (value: string | number | null) => ({ value, type: typeof value === "number" ? "n" : "s", formula: false });

describe("parsePartialDate", () => {
  it("stores partial dates as the first day with their precision", () => {
    expect(parsePartialDate(s("2022"), "Year")).toEqual({ date: "2022-01-01", precision: "Year" });
    expect(parsePartialDate(s("2025-07"), "Month")).toEqual({ date: "2025-07-01", precision: "Month" });
    expect(parsePartialDate(s("2023-10-13"), "Exact")).toEqual({ date: "2023-10-13", precision: "Exact" });
    expect(parsePartialDate(s("2025-05-14"), "No later than")).toEqual({ date: "2025-05-14", precision: "No later than" });
  });

  it("allows both blank", () => {
    expect(parsePartialDate(null, null)).toEqual({ date: null, precision: null });
    expect(parsePartialDate(s(""), null)).toEqual({ date: null, precision: null });
  });

  it("never infers a missing precision or date", () => {
    expect(parsePartialDate(s("2024"), null).error).toMatch(/precision is blank/);
    expect(parsePartialDate(null, "Year").error).toMatch(/date is blank/);
  });

  it("rejects a precision that disagrees with the text", () => {
    expect(parsePartialDate(s("2025-07-01"), "Month").error).toBeTruthy();
    expect(parsePartialDate(s("2024"), "No later than").error).toMatch(/full YYYY-MM-DD/);
    expect(parsePartialDate(s("2024-05"), "Exact").error).toBeTruthy();
    expect(parsePartialDate(s("2025-02-30"), "Exact").error).toMatch(/not a real date/);
    expect(parsePartialDate(s("May 2025"), "Month").error).toBeTruthy();
    expect(parsePartialDate(s("2024"), "Roughly").error).toMatch(/unknown precision/);
  });

  it("handles numeric cells from a re-export", () => {
    expect(parsePartialDate(s(2022), "Year")).toEqual({ date: "2022-01-01", precision: "Year" });
    const serial = parsePartialDate(s(45839), "Month"); // 2025-07-01
    expect(serial.date).toBe("2025-07-01");
    expect(serial.warning).toBeTruthy();
    expect(parsePartialDate(s(45840), "Month").error).toBeTruthy(); // 2025-07-02 isn't a Month value
  });

  it("infers precision from format only where the sheet has no precision column", () => {
    expect(parsePartialDate(s("2025-07"), undefined)).toEqual({ date: "2025-07-01", precision: "Month" });
    expect(parsePartialDate(s("2025"), undefined)).toEqual({ date: "2025-01-01", precision: "Year" });
  });
});

// Build a workbook object in the shape readWorkbook() returns.
type Row = Record<string, string | number | null>;
function sheet(name: keyof typeof SHEETS, rows: Row[]) {
  const cols: string[] = SHEETS[name].columns;
  return {
    rows: [
      { rowNumber: 1, cells: cols.map((c) => s(c)) },
      ...rows.map((r, i) => ({ rowNumber: i + 2, cells: cols.map((c) => s(r[c] ?? null)) })),
    ],
  };
}
const venue = (o: Row = {}): Row => ({ venue_id: "test-club", name: "Test Club", status: "Open", last_checked: "2026-12-23", ...o });
const court = (o: Row = {}): Row => ({ court_id: "test-club-1", venue_id: "test-club", status: "Open", cover: "Indoor", ...o });
function wb(p: { venues?: Row[]; courts?: Row[]; history?: Row[]; names?: Row[] } = {}) {
  return {
    venues: sheet("venues", p.venues ?? [venue()]),
    courts: sheet("courts", p.courts ?? [court()]),
    venue_status_history: sheet("venue_status_history", p.history ?? []),
    venue_names: sheet("venue_names", p.names ?? []),
  };
}

describe("transformWorkbook", () => {
  it("accepts a valid minimal workbook and splits aliases", () => {
    const r = transformWorkbook(wb({ venues: [venue({ other_names: "A; B" })] }));
    expect(r.errors).toEqual([]);
    expect(r.tables.venues[0].aliases).toEqual(["A", "B"]);
    expect(r.tables.venues[0].last_checked).toBe("2026-12-23");
  });

  it("drops calculated columns and keeps internal ones for the service-role import", () => {
    const r = transformWorkbook(wb({ venues: [venue({ courts_recorded: 1, notes: "n", confidence: "High" })] }));
    expect(r.tables.venues[0]).not.toHaveProperty("courts_recorded");
    expect(r.tables.venues[0]).toMatchObject({ notes: "n", confidence: "High" });
  });

  it("rejects bad fixed-list values, bad slugs, duplicates and orphans", () => {
    const r = transformWorkbook(wb({
      venues: [venue({ status: "Shut" }), venue(), venue({ venue_id: "Bad Slug" })],
      courts: [court({ surface_color: "Teal" }), court(), court({ court_id: "x", venue_id: "nope" })],
    }));
    const msgs = r.errors.map((e: { msg: string }) => e.msg).join("\n");
    expect(msgs).toMatch(/status "Shut"/);
    expect(msgs).toMatch(/duplicate venue_id/);
    expect(msgs).toMatch(/must be lowercase/);
    expect(msgs).toMatch(/surface_color "Teal"/);
    expect(msgs).toMatch(/duplicate court_id/);
    expect(msgs).toMatch(/"nope" is not in the venues sheet/);
  });

  it("requires both coordinates, inside the Philippines", () => {
    expect(transformWorkbook(wb({ venues: [venue({ latitude: 14.5 })] })).errors[0].msg).toMatch(/both/);
    expect(transformWorkbook(wb({ venues: [venue({ latitude: 121, longitude: 14.5 })] })).errors[0].msg).toMatch(/outside the Philippines/);
    expect(transformWorkbook(wb({ venues: [venue({ latitude: 14.55, longitude: 121.05 })] })).errors).toEqual([]);
  });

  it("errors when the opening date disagrees with the Opened history row", () => {
    const r = transformWorkbook(wb({
      venues: [venue({ opened_on: "2024", opened_precision: "Year" })],
      history: [{ venue_id: "test-club", event: "Opened", event_date: "2025", date_precision: "Year" }],
    }));
    expect(r.errors[0].msg).toMatch(/disagrees with history/);
  });

  it("gives history rows stable import keys", () => {
    const r = transformWorkbook(wb({
      history: [
        { venue_id: "test-club", event: "Expanded" },
        { venue_id: "test-club", event: "Expanded" },
        { venue_id: "test-club", event: "Closed" },
      ],
    }));
    expect(r.tables.venue_status_history.map((h: { import_key: string }) => h.import_key))
      .toEqual(["test-club:Expanded:1", "test-club:Expanded:2", "test-club:Closed:1"]);
  });

  it("refuses unknown columns so data is never silently dropped", () => {
    const w = wb();
    w.courts.rows[0].cells.push(s("court_colour"));
    expect(transformWorkbook(w).errors[0].msg).toMatch(/unexpected column/);
  });

  it("warns, but does not invent, a closing date for a Closed venue", () => {
    const r = transformWorkbook(wb({ venues: [venue({ status: "Closed" })], courts: [court({ status: "Closed" })] }));
    expect(r.errors).toEqual([]);
    expect(r.tables.venues[0].closed_on).toBeNull();
    expect(r.warnings.some((w: { msg: string }) => /closing date unknown/.test(w.msg))).toBe(true);
  });
});
