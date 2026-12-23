// Minimal, dependency-free .xlsx reader: enough for the court workbook (plain cells,
// shared strings, inline strings, cached formula values). Uses only node:zlib.
//
// readWorkbook(buffer) -> { [sheetName]: { rows: Array<{ rowNumber, cells: Cell[] }> } }
// Cell = { value: string | number | boolean | null, type: "s"|"n"|"b"|"str"|"e"|null, formula: boolean }

import { inflateRawSync } from "node:zlib";

function readZip(buf) {
  // Find End Of Central Directory record (signature 0x06054b50) from the end.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Not a zip/xlsx file (no end-of-central-directory record).");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (p === 0xffffffff) throw new Error("Zip64 workbooks are not supported.");

  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Corrupt zip central directory.");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;

    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`Corrupt zip entry: ${name}`);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + compSize);
    files.set(name, { method, raw });
  }
  return {
    has: (name) => files.has(name),
    read(name) {
      const f = files.get(name);
      if (!f) throw new Error(`Missing ${name} in workbook.`);
      if (f.method === 0) return f.raw.toString("utf8");
      if (f.method === 8) return inflateRawSync(f.raw).toString("utf8");
      throw new Error(`Unsupported zip compression method ${f.method} for ${name}.`);
    },
  };
}

function decodeXml(s) {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    // Excel escapes control chars as _xHHHH_
    .replace(/_x([0-9a-fA-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function textOf(fragment) {
  // Concatenate every <t> run, ignoring phonetic hints.
  const cleaned = fragment.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of cleaned.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += decodeXml(m[1] ?? "");
  return out;
}

function attr(attrs, name) {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`));
  return m ? decodeXml(m[1]) : null;
}

function colIndex(ref) {
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function readWorkbook(buffer) {
  const zip = readZip(buffer);

  const shared = [];
  if (zip.has("xl/sharedStrings.xml")) {
    for (const m of zip.read("xl/sharedStrings.xml").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)) {
      shared.push(m[1] ? textOf(m[1]) : "");
    }
  }

  const rels = new Map();
  for (const m of zip.read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    rels.set(attr(m[1], "Id"), attr(m[1], "Target"));
  }

  const result = {};
  for (const m of zip.read("xl/workbook.xml").matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const name = attr(m[1], "name");
    const target = rels.get(attr(m[1], "r:id"));
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const xml = zip.read(path);

    const rows = [];
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rowNumber = Number(attr(rm[1], "r"));
      const cells = [];
      for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(cm[1], "r");
        const t = attr(cm[1], "t");
        const inner = cm[2] ?? "";
        const v = inner.match(/<v>([\s\S]*?)<\/v>/);
        const formula = /<f\b/.test(inner);
        let value = null;
        let type = null;
        if (t === "s" && v) { value = shared[Number(v[1])] ?? ""; type = "s"; }
        else if (t === "inlineStr") { value = textOf(inner); type = "s"; }
        else if (t === "str" && v) { value = decodeXml(v[1]); type = "str"; }
        else if (t === "b" && v) { value = v[1] === "1"; type = "b"; }
        else if (t === "e" && v) { value = decodeXml(v[1]); type = "e"; }
        else if (v) { value = Number(v[1]); type = "n"; }
        cells[colIndex(ref)] = { value, type, formula };
      }
      rows.push({ rowNumber, cells });
    }
    result[name] = { rows };
  }
  return result;
}
