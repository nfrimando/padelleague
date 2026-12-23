#!/usr/bin/env node
// Import data/padel-courts.xlsx into the /courts tables.
//
//   npm run courts:import                        # dry run: validate + diff against the DB (read-only)
//   npm run courts:import -- --offline           # dry run: validate only, no DB connection
//   npm run courts:import -- --apply             # write (asks you to type the project ref)
//   npm run courts:import -- --apply --force     # also overwrite rows edited in Supabase since the last import
//   npm run courts:import -- --file path/to.xlsx # another workbook (default data/padel-courts.xlsx)
//
// Safe to rerun: rows are upserted by key (venue_id, court_id, venue_id+name, history import_key).
// It never deletes anything, and never reads or writes venue_submissions.
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local (never committed).
// The service role key is only used in this local script, never sent to the browser.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { readWorkbook } from "./lib/xlsx.mjs";
import { transformWorkbook } from "./lib/transform.mjs";

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };

const APPLY = flag("--apply");
const OFFLINE = flag("--offline");
const FORCE = flag("--force");
const YES = flag("--yes");
const FILE = opt("--file", "data/padel-courts.xlsx");

if (APPLY && OFFLINE) { console.error("--apply and --offline can't be combined."); process.exit(2); }

// Table -> key columns. Order matters for writes (venues before children).
const TABLES = [
  { name: "venues", key: ["venue_id"] },
  { name: "courts", key: ["court_id"] },
  { name: "venue_names", key: ["venue_id", "name"] },
  { name: "venue_status_history", key: ["import_key"] },
];

// ─── 1. Read + validate ───────────────────────────────────────────────────────

const buf = readFileSync(FILE);
const sha = createHash("sha256").update(buf).digest("hex").slice(0, 12);
console.log(`Workbook: ${FILE} (sha256 ${sha})`);
console.log(`Mode:     ${APPLY ? "APPLY" : OFFLINE ? "dry run, offline" : "dry run (read-only DB diff)"}\n`);

const { tables, errors, warnings, summary } = transformWorkbook(readWorkbook(buf));

const fmt = (x) => `  [${x.sheet}${x.row ? ` row ${x.row}` : ""}] ${x.msg}`;
console.log("Parsed:");
console.log(`  venues  ${summary.venues}  ${JSON.stringify(summary.venuesByStatus)}`);
console.log(`  courts  ${summary.courts}  ${JSON.stringify(summary.courtsByStatus)}`);
console.log(`  history ${summary.history}`);
console.log(`  names   ${summary.names}`);
console.log(`  coords  ${summary.venuesWithCoordinates}/${summary.venues} venues   opening date ${summary.venuesWithOpeningDate}/${summary.venues}   court colour ${summary.courtsWithColor}/${summary.courts}`);

if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}) — import allowed, but check these:`);
  warnings.forEach((w) => console.log(fmt(w)));
}
if (errors.length) {
  console.log(`\nERRORS (${errors.length}) — fix these in the sheet, nothing was imported:`);
  errors.forEach((e) => console.log(fmt(e)));
  process.exit(1);
}
console.log("\nValidation passed.");
if (OFFLINE) process.exit(0);

// ─── 2. Diff against the database (read-only) ─────────────────────────────────

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("\nNEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. Run via `npm run courts:import` (loads .env.local), or use --offline.");
  process.exit(2);
}
const projectRef = new URL(url).hostname.split(".")[0];
console.log(`\nDatabase: ${projectRef}`);

const { createClient } = await import("@supabase/supabase-js");
const db = createClient(url, key, { auth: { persistSession: false } });

const norm = (v) => {
  if (v === undefined || v === null || v === "") return null;
  if (Array.isArray(v)) return JSON.stringify(v);
  if (typeof v === "number") return v;
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
};
const keyOf = (row, cols) => cols.map((c) => row[c]).join("::");

const plan = [];
let conflicts = 0;
for (const t of TABLES) {
  const sheetRows = tables[t.name];
  const cols = Object.keys(sheetRows[0] ?? {});
  const { data, error } = await db.from(t.name).select("*").range(0, 9999);
  if (error) {
    console.error(`\nCould not read ${t.name}: ${error.message}\nHas the migration been applied?`);
    process.exit(2);
  }
  const dbRows = new Map((data ?? []).map((r) => [keyOf(r, t.key), r]));
  const inserts = [], updates = [], unchanged = [], conflicted = [];

  for (const row of sheetRows) {
    const existing = dbRows.get(keyOf(row, t.key));
    if (!existing) { inserts.push(row); continue; }
    const changed = cols.filter((c) => JSON.stringify(norm(row[c])) !== JSON.stringify(norm(existing[c])));
    if (changed.length === 0) { unchanged.push(row); continue; }
    const editedInDb = !existing.imported_at || new Date(existing.updated_at) > new Date(existing.imported_at);
    (editedInDb ? conflicted : updates).push({ row, existing, changed });
  }
  const sheetKeys = new Set(sheetRows.map((r) => keyOf(r, t.key)));
  const dbOnly = [...dbRows.keys()].filter((k) => !sheetKeys.has(k));

  console.log(`\n${t.name}: ${inserts.length} new, ${updates.length} changed, ${unchanged.length} unchanged, ${conflicted.length} CONFLICT, ${dbOnly.length} only in DB (kept)`);
  for (const r of inserts) console.log(`  + ${keyOf(r, t.key)}`);
  for (const u of updates) {
    console.log(`  ~ ${keyOf(u.row, t.key)}`);
    for (const c of u.changed) console.log(`      ${c}: ${JSON.stringify(u.existing[c])} -> ${JSON.stringify(u.row[c])}`);
  }
  for (const u of conflicted) {
    console.log(`  ! ${keyOf(u.row, t.key)}  edited in Supabase ${u.existing.updated_at}${u.existing.imported_at ? `, last imported ${u.existing.imported_at}` : ", never imported"}`);
    for (const c of u.changed) console.log(`      ${c}: Supabase ${JSON.stringify(u.existing[c])}  vs sheet ${JSON.stringify(u.row[c])}`);
  }
  for (const k of dbOnly) console.log(`  = ${k}  (in Supabase, not in sheet; left alone)`);

  conflicts += conflicted.length;
  plan.push({ table: t, rows: [...inserts, ...updates.map((u) => u.row), ...(FORCE ? conflicted.map((u) => u.row) : [])] });
}

if (conflicts) {
  console.log(`\n${conflicts} row(s) were edited in Supabase after the last import and the sheet differs.`);
  console.log(FORCE
    ? "--force given: the sheet values WILL overwrite them."
    : "They will NOT be overwritten. Copy the Supabase values into the sheet, or rerun with --force to let the sheet win.");
}

const total = plan.reduce((n, p) => n + p.rows.length, 0);
if (!APPLY) {
  console.log(`\nDry run: ${total} row(s) would be written. Nothing was changed. Rerun with --apply to write.`);
  process.exit(0);
}
if (conflicts && !FORCE) {
  console.log("\nAborting: resolve the conflicts above first (or pass --force).");
  process.exit(1);
}
if (total === 0) { console.log("\nNothing to write."); process.exit(0); }

// ─── 3. Apply ─────────────────────────────────────────────────────────────────

if (!YES) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\nWrite ${total} row(s) to project "${projectRef}"? Type the project ref to confirm: `);
  rl.close();
  if (answer.trim() !== projectRef) { console.log("Not confirmed. Nothing written."); process.exit(1); }
}

const runStamp = new Date().toISOString(); // the DB trigger pins imported_at to its own now()
for (const { table, rows } of plan) {
  if (rows.length === 0) continue;
  const payload = rows.map((r) => ({ ...r, imported_at: runStamp }));
  const { error } = await db.from(table.name).upsert(payload, { onConflict: table.key.join(",") });
  if (error) {
    console.error(`\nFailed writing ${table.name}: ${error.message}`);
    console.error("Earlier tables may already be written. Fix the cause and rerun; the import is idempotent.");
    process.exit(1);
  }
  console.log(`  wrote ${rows.length} ${table.name}`);
}
console.log("\nDone.");
