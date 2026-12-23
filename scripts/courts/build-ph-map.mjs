#!/usr/bin/env node
// Dev-only: turn geoBoundaries GeoJSON into the small, pre-projected SVG paths used by /courts.
// No dependencies. Run rarely (only if the boundary data or map framing changes):
//
//   node scripts/courts/build-ph-map.mjs <ADM1_simplified.geojson> <ADM3_simplified.geojson>
//
// Download (gbOpen PHL, CC BY 3.0 IGO — credit shown on the page):
//   https://www.geoboundaries.org/api/current/gbOpen/PHL/ADM1/  -> simplifiedGeometryGeoJSON
//   https://www.geoboundaries.org/api/current/gbOpen/PHL/ADM3/  -> simplifiedGeometryGeoJSON
//
// Writes src/components/courts/phMapData.ts (generated; do not edit by hand).

import { readFileSync, writeFileSync } from "node:fs";

const [adm1Path, adm3Path] = process.argv.slice(2);
if (!adm1Path || !adm3Path) {
  console.error("usage: node scripts/courts/build-ph-map.mjs <ADM1.geojson> <ADM3.geojson>");
  process.exit(2);
}

// Equirectangular projection scaled by cos(latitude) at the centre of the country. At this
// size and latitude range it is visually indistinguishable from Mercator and trivial to
// reproduce at runtime (src/lib/courts/projection.ts).
const K = Math.cos((12.5 * Math.PI) / 180);
function frame(bbox, width) {
  const scale = width / ((bbox.lngMax - bbox.lngMin) * K);
  const height = Math.round((bbox.latMax - bbox.latMin) * scale);
  return { ...bbox, k: K, scale, width, height };
}
const MAIN = frame({ lngMin: 116.9, lngMax: 126.7, latMin: 4.5, latMax: 21.2 }, 520);
const INSET = frame({ lngMin: 120.9, lngMax: 121.16, latMin: 14.34, latMax: 14.79 }, 300);

const project = (f, [lng, lat]) => [(lng - f.lngMin) * f.k * f.scale, (f.latMax - lat) * f.scale];

// ─── geometry helpers ─────────────────────────────────────────────────────────

function polygonsOf(geom) {
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  return [];
}

function area(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}

function simplify(points, tol) {
  // Douglas–Peucker, iterative.
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let max = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      let d2;
      if (len2 === 0) d2 = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d2 = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      }
      if (d2 > max) { max = d2; idx = i; }
    }
    if (max > t2) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

function clipRing(ring, w, h, m = 4) {
  // Sutherland–Hodgman against the rectangle [-m, w+m] x [-m, h+m].
  const edges = [
    (p) => p[0] >= -m, (p) => p[0] <= w + m, (p) => p[1] >= -m, (p) => p[1] <= h + m,
  ];
  const cut = [
    (a, b) => { const t = (-m - a[0]) / (b[0] - a[0]); return [-m, a[1] + t * (b[1] - a[1])]; },
    (a, b) => { const t = (w + m - a[0]) / (b[0] - a[0]); return [w + m, a[1] + t * (b[1] - a[1])]; },
    (a, b) => { const t = (-m - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), -m]; },
    (a, b) => { const t = (h + m - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), h + m]; },
  ];
  let out = ring;
  for (let e = 0; e < 4; e++) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i], prev = input[(i + input.length - 1) % input.length];
      const ci = edges[e](cur), pi = edges[e](prev);
      if (ci) { if (!pi) out.push(cut[e](prev, cur)); out.push(cur); }
      else if (pi) out.push(cut[e](prev, cur));
    }
    if (out.length === 0) break;
  }
  return out;
}

const r1 = (n) => Math.round(n * 10) / 10;
function ringsToPath(rings) {
  return rings
    .map((ring) => "M" + ring.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L") + "Z")
    .join("");
}

function buildPath(geom, f, { tol, minArea, clip }) {
  const rings = [];
  for (const poly of polygonsOf(geom)) {
    // Outer ring only: holes (lakes) are not drawn at this scale.
    let ring = poly[0].map((c) => project(f, c));
    if (clip) {
      ring = clipRing(ring, f.width, f.height);
      if (ring.length < 3) continue;
    }
    ring = simplify(ring, tol);
    if (ring.length < 3 || area(ring) < minArea) continue;
    rings.push(ring);
  }
  return ringsToPath(rings);
}

function inside([x, y], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ─── build ────────────────────────────────────────────────────────────────────

const adm1 = JSON.parse(readFileSync(adm1Path, "utf8"));
const adm3 = JSON.parse(readFileSync(adm3Path, "utf8"));

const regions = adm1.features.map((ft) => ({
  name: ft.properties.shapeName,
  d: buildPath(ft.geometry, MAIN, { tol: 0.7, minArea: 3 }),
}));

const insetLand = adm1.features
  .map((ft) => ({
    name: ft.properties.shapeName,
    d: buildPath(ft.geometry, INSET, { tol: 0.35, minArea: 2, clip: true }),
  }))
  .filter((r) => r.d);

const ncr = adm1.features.find((ft) => ft.properties.shapeName === "NCR");
if (!ncr) throw new Error("NCR not found in ADM1");
const ncrRings = polygonsOf(ncr.geometry).map((p) => p[0]);
const insetCities = adm3.features
  .filter((ft) => {
    const ring = polygonsOf(ft.geometry)[0]?.[0];
    if (!ring) return false;
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    return ncrRings.some((r) => inside(c, r));
  })
  .map((ft) => ({
    name: ft.properties.shapeName,
    d: buildPath(ft.geometry, INSET, { tol: 0.35, minArea: 2, clip: true }),
  }))
  .filter((c) => c.d);

const frameOut = (f) => ({
  lngMin: f.lngMin, latMax: f.latMax, latMin: f.latMin, lngMax: f.lngMax,
  k: Number(f.k.toFixed(6)), scale: Number(f.scale.toFixed(4)), width: f.width, height: f.height,
});

const out = `// GENERATED by scripts/courts/build-ph-map.mjs — do not edit by hand.
// Boundaries: geoBoundaries gbOpen PHL ADM1 + ADM3 (2020), source NAMRIA / PSA / OCHA Philippines,
// licence CC BY 3.0 IGO. Credited on /courts.

export type MapFrame = { lngMin: number; lngMax: number; latMin: number; latMax: number; k: number; scale: number; width: number; height: number };

export const MAIN_FRAME: MapFrame = ${JSON.stringify(frameOut(MAIN))};
export const INSET_FRAME: MapFrame = ${JSON.stringify(frameOut(INSET))};

/** Regions (ADM1) for the national map. */
export const REGION_PATHS: { name: string; d: string }[] = ${JSON.stringify(regions)};

/** Land clipped to the Metro Manila inset. */
export const INSET_LAND_PATHS: { name: string; d: string }[] = ${JSON.stringify(insetLand)};

/** Metro Manila cities and municipality (ADM3) for the inset. */
export const INSET_CITY_PATHS: { name: string; d: string }[] = ${JSON.stringify(insetCities)};
`;
writeFileSync("src/components/courts/phMapData.ts", out);
console.log(`regions ${regions.length}, inset land ${insetLand.length}, NCR cities ${insetCities.length}, ${(out.length / 1024).toFixed(1)} KB`);
