// Validate + transform the court workbook into rows for the five /courts tables
// (four, really: venue_submissions is never read from or written by the import).
// Pure functions, no I/O, so they can be unit-tested.
//
// Rules (see supabase/migrations/20261223000000_add_venues_courts.sql):
// - Never invent data. A date without a precision, or a precision without a date, is an error.
// - Partial dates are stored as the first day of the period with a precision column.
// - Values for fixed lists must match the workbook dropdowns exactly.

export const STATUSES = ["Open", "Unconfirmed", "Planned", "Temporarily closed", "Closed"];
export const PRECISIONS = ["Exact", "Month", "Year", "No later than"];
export const CONFIDENCE = ["High", "Medium", "Low"];
export const COVERS = ["Indoor", "Roofed", "Outdoor", "Unknown"];
export const COLORS = ["Blue", "Green", "Pink", "Red", "Grey", "Purple", "Orange", "Terracotta", "Black", "Other"];
export const COLOR_BASIS = ["Published", "From court name", "From photo", "Seen in person"];
export const HISTORY_EVENTS = [
  "Built", "Soft opened", "Opened", "Expanded", "Reduced",
  "Temporarily closed", "Reopened", "Closed", "Renamed", "Relocated",
];

// Sheet -> expected headers. `ignore` columns are read but not stored (calculated).
export const SHEETS = {
  venues: {
    columns: [
      "venue_id", "name", "status", "courts_recorded", "courts_open", "city", "province", "region",
      "confidence", "opened_on", "opened_precision", "closed_on", "closed_precision", "venue_type",
      "access", "operator", "other_names", "booking_url", "latitude", "longitude", "google_place_id",
      "last_checked", "source_1", "source_2", "notes",
    ],
    ignore: ["courts_recorded", "courts_open"],
  },
  courts: {
    columns: [
      "court_id", "venue_id", "court_label", "surface_color", "color_basis", "cover", "glass",
      "status", "added_on", "removed_on", "notes",
    ],
    ignore: [],
  },
  venue_status_history: {
    columns: ["venue_id", "event", "event_date", "date_precision", "detail", "source"],
    ignore: [],
  },
  venue_names: {
    columns: ["venue_id", "name", "used_from", "used_until", "date_precision", "source"],
    ignore: [],
  },
};
// Present in the workbook, deliberately not imported.
export const SKIPPED_SHEETS = ["to_check", "Dropdown options", "venue_submissions"];

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PH_BOX = { latMin: 4, latMax: 22, lngMin: 116, lngMax: 127 };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pad(n) { return String(n).padStart(2, "0"); }

function isRealDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function excelSerialToParts(serial) {
  // Excel's 1900 date system (epoch 1899-12-30 accounts for the 1900 leap-year bug).
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const dt = new Date(ms);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

/** Cell -> trimmed string or null. */
export function text(cell) {
  if (cell == null || cell.value == null) return null;
  const s = String(cell.value).trim();
  return s === "" ? null : s;
}

/**
 * Parse a partial date cell.
 * @param cell       workbook cell
 * @param precision  precision string from the sheet, or undefined to infer from the text format
 *                   (only for columns with no precision column: courts.added_on/removed_on,
 *                   venue_names.used_until).
 * @returns { date, precision, error?, warning? }
 */
export function parsePartialDate(cell, precision) {
  const inferring = precision === undefined;
  const prec = inferring ? null : precision;

  if (cell == null || cell.value == null || String(cell.value).trim() === "") {
    if (prec) return { date: null, precision: null, error: `precision "${prec}" given but the date is blank` };
    return { date: null, precision: null };
  }
  if (prec && !PRECISIONS.includes(prec)) {
    return { date: null, precision: null, error: `unknown precision "${prec}" (allowed: ${PRECISIONS.join(", ")})` };
  }

  let y, m = null, d = null, fromSerial = false, warning;
  if (typeof cell.value === "number") {
    if (Number.isInteger(cell.value) && cell.value >= 1900 && cell.value <= 2100) {
      y = cell.value;
    } else if (cell.value > 20000 && cell.value < 80000) {
      ({ y, m, d } = excelSerialToParts(cell.value));
      fromSerial = true;
      warning = `cell is a spreadsheet date (${y}-${pad(m)}-${pad(d)}); format date columns as plain text to keep partial dates exact`;
    } else {
      return { date: null, precision: null, error: `"${cell.value}" is not a date` };
    }
  } else {
    const s = String(cell.value).trim();
    const mm = s.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
    if (!mm) return { date: null, precision: null, error: `"${s}" is not YYYY, YYYY-MM or YYYY-MM-DD` };
    y = Number(mm[1]);
    m = mm[2] ? Number(mm[2]) : null;
    d = mm[3] ? Number(mm[3]) : null;
  }
  if (m != null && (m < 1 || m > 12)) return { date: null, precision: null, error: `month ${m} is invalid` };
  if (d != null && !isRealDate(y, m, d)) return { date: null, precision: null, error: `${y}-${pad(m)}-${pad(d)} is not a real date` };

  const shape = d != null ? "day" : m != null ? "month" : "year";

  if (inferring) {
    if (fromSerial) return { date: null, precision: null, error: "spreadsheet date with no precision column; type it as text (YYYY, YYYY-MM or YYYY-MM-DD)" };
    const inferred = shape === "day" ? "Exact" : shape === "month" ? "Month" : "Year";
    return { date: `${y}-${pad(m ?? 1)}-${pad(d ?? 1)}`, precision: inferred };
  }
  if (!prec) {
    return { date: null, precision: null, error: "date given but precision is blank (fill in Exact, Month, Year or No later than)" };
  }

  // Precision must agree with what the cell actually says.
  if (prec === "Exact" || prec === "No later than") {
    if (shape !== "day") return { date: null, precision: null, error: `precision "${prec}" needs a full YYYY-MM-DD date` };
  } else if (prec === "Month") {
    if (fromSerial) {
      if (d !== 1) return { date: null, precision: null, error: `Month precision but the date cell is ${y}-${pad(m)}-${pad(d)}` };
    } else if (shape !== "month") {
      return { date: null, precision: null, error: `Month precision needs YYYY-MM` };
    }
  } else if (prec === "Year") {
    if (fromSerial) {
      if (m !== 1 || d !== 1) return { date: null, precision: null, error: `Year precision but the date cell is ${y}-${pad(m)}-${pad(d)}` };
    } else if (shape !== "year") {
      return { date: null, precision: null, error: `Year precision needs YYYY` };
    }
  }
  return { date: `${y}-${pad(m ?? 1)}-${pad(d ?? 1)}`, precision: prec, ...(warning ? { warning } : {}) };
}

function isHttpUrl(s) {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function looksLikeCommentary(s) {
  return /[()?]|\blikely\b|\bmaybe\b|\bshared\b/i.test(s);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

/**
 * @param workbook result of readWorkbook()
 * @returns {{ tables, errors, warnings, summary }}
 */
export function transformWorkbook(workbook) {
  const errors = [];
  const warnings = [];
  const err = (sheet, row, msg) => errors.push({ sheet, row, msg });
  const warn = (sheet, row, msg) => warnings.push({ sheet, row, msg });

  // Read each sheet into objects keyed by header, after checking headers.
  const sheets = {};
  for (const [name, spec] of Object.entries(SHEETS)) {
    const sheet = workbook[name];
    if (!sheet) { err(name, null, `sheet "${name}" is missing`); sheets[name] = []; continue; }
    const [headerRow, ...dataRows] = sheet.rows;
    const headers = (headerRow?.cells ?? []).map((c) => text(c));
    const missing = spec.columns.filter((c) => !headers.includes(c));
    const extra = headers.filter((h) => h && !spec.columns.includes(h));
    if (missing.length) err(name, headerRow?.rowNumber ?? 1, `missing column(s): ${missing.join(", ")}`);
    if (extra.length) err(name, headerRow?.rowNumber ?? 1, `unexpected column(s): ${extra.join(", ")} (rename or remove, so no data is silently dropped)`);
    sheets[name] = dataRows
      .map((r) => {
        const obj = { _row: r.rowNumber };
        headers.forEach((h, i) => { if (h) obj[h] = r.cells[i] ?? null; });
        return obj;
      })
      .filter((o) => spec.columns.some((c) => !spec.ignore.includes(c) && text(o[c]) !== null));
  }
  const known = new Set([...Object.keys(SHEETS), ...SKIPPED_SHEETS]);
  for (const name of Object.keys(workbook)) {
    if (!known.has(name)) warn(name, null, `sheet "${name}" is not recognised and was ignored`);
  }

  const date = (sheet, row, field, cell, precision) => {
    const r = parsePartialDate(cell, precision);
    if (r.error) err(sheet, row, `${field}: ${r.error}`);
    if (r.warning) warn(sheet, row, `${field}: ${r.warning}`);
    return r;
  };
  const oneOf = (sheet, row, field, value, allowed, required = false) => {
    if (value == null) {
      if (required) err(sheet, row, `${field} is required`);
      return value;
    }
    if (!allowed.includes(value)) err(sheet, row, `${field} "${value}" is not one of: ${allowed.join(", ")}`);
    return value;
  };

  // ── venues
  const venues = [];
  const venueById = new Map();
  for (const r of sheets.venues) {
    const S = "venues", row = r._row;
    const venue_id = text(r.venue_id);
    if (!venue_id) { err(S, row, "venue_id is required"); continue; }
    if (!SLUG_RE.test(venue_id)) err(S, row, `venue_id "${venue_id}" must be lowercase letters/digits separated by single hyphens`);
    if (venueById.has(venue_id)) { err(S, row, `duplicate venue_id "${venue_id}" (also row ${venueById.get(venue_id)._row})`); continue; }

    const name = text(r.name);
    if (!name) err(S, row, "name is required");
    const status = oneOf(S, row, "status", text(r.status), STATUSES, true);
    const confidence = oneOf(S, row, "confidence", text(r.confidence), CONFIDENCE);
    const opened = date(S, row, "opened_on", r.opened_on, text(r.opened_precision));
    const closed = date(S, row, "closed_on", r.closed_on, text(r.closed_precision));
    const last = date(S, row, "last_checked", r.last_checked, text(r.last_checked) == null ? null : "Exact");

    const latT = r.latitude?.value, lngT = r.longitude?.value;
    let latitude = null, longitude = null;
    const hasLat = text(r.latitude) != null, hasLng = text(r.longitude) != null;
    if (hasLat !== hasLng) err(S, row, "latitude and longitude must both be filled or both blank");
    if (hasLat && hasLng) {
      latitude = Number(latT); longitude = Number(lngT);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) err(S, row, `latitude/longitude must be numbers ("${latT}", "${lngT}")`);
      else if (latitude < PH_BOX.latMin || latitude > PH_BOX.latMax || longitude < PH_BOX.lngMin || longitude > PH_BOX.lngMax) {
        err(S, row, `coordinates ${latitude}, ${longitude} are outside the Philippines (lat ${PH_BOX.latMin}–${PH_BOX.latMax}, lng ${PH_BOX.lngMin}–${PH_BOX.lngMax}); swapped?`);
      } else {
        latitude = Math.round(latitude * 1e6) / 1e6;
        longitude = Math.round(longitude * 1e6) / 1e6;
      }
    }

    const booking_url = text(r.booking_url);
    if (booking_url && !isHttpUrl(booking_url)) err(S, row, `booking_url "${booking_url}" is not an http(s) URL`);

    const aliases = (text(r.other_names) ?? "").split(";").map((s) => s.trim()).filter(Boolean);
    for (const a of aliases) {
      if (looksLikeCommentary(a)) warn(S, row, `other_names entry "${a}" looks like a note, and will be shown publicly as an alias`);
    }
    const operator = text(r.operator);
    if (operator && looksLikeCommentary(operator)) warn(S, row, `operator "${operator}" looks like it contains a note, and will be shown publicly`);

    if (status === "Closed" && !closed.date) warn(S, row, `status is Closed but closed_on is blank (page will say "closing date unknown")`);
    if (closed.date && status !== "Closed" && status !== "Temporarily closed") warn(S, row, `closed_on is set but status is "${status}"`);

    const v = {
      venue_id, name, status, confidence,
      city: text(r.city), province: text(r.province), region: text(r.region),
      opened_on: opened.date, opened_precision: opened.precision,
      closed_on: closed.date, closed_precision: closed.precision,
      venue_type: text(r.venue_type), access: text(r.access), operator, aliases, booking_url,
      latitude, longitude,
      google_place_id: text(r.google_place_id),
      last_checked: last.date,
      source_1: text(r.source_1), source_2: text(r.source_2),
      notes: text(r.notes),
    };
    venueById.set(venue_id, { ...v, _row: row });
    venues.push(v);
  }

  // ── courts
  const courts = [];
  const courtIds = new Map();
  const courtsByVenue = new Map();
  for (const r of sheets.courts) {
    const S = "courts", row = r._row;
    const court_id = text(r.court_id);
    if (!court_id) { err(S, row, "court_id is required"); continue; }
    if (courtIds.has(court_id)) { err(S, row, `duplicate court_id "${court_id}" (also row ${courtIds.get(court_id)})`); continue; }
    courtIds.set(court_id, row);

    const venue_id = text(r.venue_id);
    if (!venue_id) err(S, row, "venue_id is required");
    else if (!venueById.has(venue_id)) err(S, row, `venue_id "${venue_id}" is not in the venues sheet`);

    const surface_color = oneOf(S, row, "surface_color", text(r.surface_color), COLORS);
    const color_basis = oneOf(S, row, "color_basis", text(r.color_basis), COLOR_BASIS);
    if (color_basis && !surface_color) err(S, row, "color_basis is set but surface_color is blank");
    if (surface_color && !color_basis) warn(S, row, "surface_color is set but color_basis is blank");
    const cover = oneOf(S, row, "cover", text(r.cover), COVERS);
    const status = oneOf(S, row, "status", text(r.status), STATUSES, true);
    const added = date(S, row, "added_on", r.added_on, undefined);
    const removed = date(S, row, "removed_on", r.removed_on, undefined);

    const c = {
      court_id, venue_id, court_label: text(r.court_label),
      surface_color, color_basis, cover, glass: text(r.glass), status,
      added_on: added.date, added_precision: added.precision,
      removed_on: removed.date, removed_precision: removed.precision,
      notes: text(r.notes),
    };
    courts.push(c);
    if (venue_id) courtsByVenue.set(venue_id, [...(courtsByVenue.get(venue_id) ?? []), { ...c, _row: row }]);
  }

  // Court status vs venue status
  for (const v of venueById.values()) {
    const cs = courtsByVenue.get(v.venue_id) ?? [];
    if (cs.length === 0) warn("venues", v._row, `${v.venue_id}: no courts recorded`);
    if (v.status === "Closed") {
      const notClosed = cs.filter((c) => c.status !== "Closed");
      if (notClosed.length) warn("courts", notClosed[0]._row, `${v.venue_id} is Closed but ${notClosed.length} court(s) are not`);
    }
    if (v.status === "Unconfirmed") {
      const open = cs.filter((c) => c.status === "Open");
      if (open.length) warn("courts", open[0]._row, `${v.venue_id} is Unconfirmed but ${open.length} court(s) are Open`);
    }
  }

  // ── venue_status_history
  const history = [];
  const keyCounts = new Map();
  for (const r of sheets.venue_status_history) {
    const S = "venue_status_history", row = r._row;
    const venue_id = text(r.venue_id);
    if (!venue_id) err(S, row, "venue_id is required");
    else if (!venueById.has(venue_id)) err(S, row, `venue_id "${venue_id}" is not in the venues sheet`);
    const event = oneOf(S, row, "event", text(r.event), HISTORY_EVENTS, true);
    const d = date(S, row, "event_date", r.event_date, text(r.date_precision));
    const base = `${venue_id}:${event}`;
    const n = (keyCounts.get(base) ?? 0) + 1;
    keyCounts.set(base, n);
    history.push({
      import_key: `${base}:${n}`, venue_id, event,
      event_date: d.date, date_precision: d.precision,
      detail: text(r.detail), source: text(r.source),
      _row: row,
    });
  }

  // Opening/closing date stored twice: venues + history. They must agree.
  for (const [evt, dateField, precField] of [["Opened", "opened_on", "opened_precision"], ["Closed", "closed_on", "closed_precision"]]) {
    for (const v of venueById.values()) {
      const rows = history.filter((h) => h.venue_id === v.venue_id && h.event === evt);
      if (rows.length > 1) warn("venue_status_history", rows[1]._row, `${v.venue_id} has ${rows.length} "${evt}" rows`);
      const dated = rows.filter((h) => h.event_date);
      if (v[dateField] && rows.length === 0) {
        warn("venues", v._row, `${v.venue_id}: ${dateField} is set but there is no "${evt}" history row`);
      }
      if (!v[dateField] && dated.length) {
        warn("venues", v._row, `${v.venue_id}: ${dateField} is blank but history has "${evt}" on ${dated[0].event_date} (${dated[0].date_precision})`);
      }
      if (v[dateField] && dated.length) {
        const h = dated[dated.length - 1];
        if (h.event_date !== v[dateField] || h.date_precision !== v[precField]) {
          err("venues", v._row, `${v.venue_id}: ${dateField} ${v[dateField]} (${v[precField]}) disagrees with history "${evt}" ${h.event_date} (${h.date_precision}) on row ${h._row}`);
        }
      }
    }
  }

  // ── venue_names
  const names = [];
  const nameKeys = new Map();
  for (const r of sheets.venue_names) {
    const S = "venue_names", row = r._row;
    const venue_id = text(r.venue_id);
    if (!venue_id) err(S, row, "venue_id is required");
    else if (!venueById.has(venue_id)) err(S, row, `venue_id "${venue_id}" is not in the venues sheet`);
    const name = text(r.name);
    if (!name) err(S, row, "name is required");
    const key = `${venue_id}:${name}`;
    if (nameKeys.has(key)) { err(S, row, `duplicate name "${name}" for ${venue_id} (also row ${nameKeys.get(key)})`); continue; }
    nameKeys.set(key, row);
    // The sheet has one date_precision column; it describes used_from. used_until's precision
    // is read from its own format (YYYY / YYYY-MM / YYYY-MM-DD).
    const from = date(S, row, "used_from", r.used_from, text(r.date_precision));
    const until = date(S, row, "used_until", r.used_until, undefined);
    if (!from.date && text(r.date_precision) == null && until.date == null && name && venueById.get(venue_id)?.name !== name) {
      warn(S, row, `"${name}" has no dates and is not the current name`);
    }
    names.push({
      venue_id, name,
      used_from: from.date, used_from_precision: from.precision,
      used_until: until.date, used_until_precision: until.precision,
      source: text(r.source),
    });
  }

  // ── Summary
  const count = (arr, f) => arr.reduce((m, x) => ((m[x[f]] = (m[x[f]] ?? 0) + 1), m), {});
  const summary = {
    venues: venues.length,
    venuesByStatus: count(venues, "status"),
    courts: courts.length,
    courtsByStatus: count(courts, "status"),
    history: history.length,
    names: names.length,
    venuesWithCoordinates: venues.filter((v) => v.latitude != null).length,
    venuesWithOpeningDate: venues.filter((v) => v.opened_on).length,
    courtsWithColor: courts.filter((c) => c.surface_color).length,
  };

  return {
    tables: {
      venues,
      courts,
      venue_names: names,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      venue_status_history: history.map(({ _row, ...h }) => h),
    },
    errors,
    warnings,
    summary,
  };
}
