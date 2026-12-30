// Generates packages/shared/src/geo-constituencies-2023.ts: the 43 Dáil constituencies (2023
// revision) and the counties each one overlaps (SPEC-0007 §4). Run by hand when the data changes:
//
//   node scripts/gen-constituency-counties.mjs
//
// Sources (Tailte Éireann, CC BY 4.0), read from their ArcGIS feature services:
// - Constituency Boundaries Ungeneralised – National Electoral Boundaries – 2023
//   (item a37ad6a3a6ff47e4a5a0ff313b418448). The later "2026" republication is missing six
//   constituencies, so the 2023 one is used.
// - Counties – National Statutory Boundaries – 2019 – Generalised 20m
//   (item 7ef9c5102d61424295e98505a00251ea).
//
// Overlap is measured by sampling a grid of points inside each constituency and asking which
// county each point falls in. A county holding under 1% of a constituency's points is boundary
// noise from the differently generalised outlines and is ignored.

import { writeFile } from "node:fs/promises";

const SERVICE = "https://services-eu1.arcgis.com/FH5XCsx8rYXqnjF5/arcgis/rest/services";
const CONSTITUENCIES = `${SERVICE}/ConstituencyBoundariesUngeneralised_National_Electoral_Boundaries_2023/FeatureServer/0`;
const COUNTIES = `${SERVICE}/Counties___OSi_National_Statutory_Boundaries___Generalised_20m/FeatureServer/0`;
const OUT = new URL("../packages/shared/src/geo-constituencies-2023.ts", import.meta.url);
const MIN_SHARE = 0.01;
const SAMPLES = 6000;

async function features(layer, nameField) {
  const all = [];
  for (let offset = 0; ; offset += 1000) {
    const url =
      `${layer}/query?where=1%3D1&outFields=${nameField}&outSR=4326&maxAllowableOffset=0.0003` +
      `&geometryPrecision=5&resultOffset=${offset}&resultRecordCount=1000&f=geojson`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const page = await res.json();
    all.push(...page.features);
    if (page.features.length < 1000) return all;
  }
}

/** name → list of polygons (each a list of rings [[lon, lat], …]), with a bounding box. */
function group(list, nameOf) {
  const out = new Map();
  for (const f of list) {
    if (!f.geometry) continue;
    const name = nameOf(f.properties);
    const entry = out.get(name) ?? { polygons: [], box: [Infinity, Infinity, -Infinity, -Infinity] };
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const rings of polys) {
      entry.polygons.push(rings);
      for (const [x, y] of rings[0]) {
        entry.box = [
          Math.min(entry.box[0], x),
          Math.min(entry.box[1], y),
          Math.max(entry.box[2], x),
          Math.max(entry.box[3], y),
        ];
      }
    }
    out.set(name, entry);
  }
  return out;
}

const inRing = (x, y, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inShape = (x, y, shape) =>
  x >= shape.box[0] &&
  x <= shape.box[2] &&
  y >= shape.box[1] &&
  y <= shape.box[3] &&
  shape.polygons.some((rings) => inRing(x, y, rings[0]) && !rings.slice(1).some((h) => inRing(x, y, h)));

const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const keyOf = (name) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const constituencies = group(await features(CONSTITUENCIES, "ENG_NAME_VALUE"), (p) =>
  p.ENG_NAME_VALUE.replace(/\s*\(\d+\)\s*$/, "").trim(),
);
const seats = new Map(
  (await features(CONSTITUENCIES, "ENG_NAME_VALUE")).map((f) => [
    f.properties.ENG_NAME_VALUE.replace(/\s*\(\d+\)\s*$/, "").trim(),
    Number(/\((\d+)\)/.exec(f.properties.ENG_NAME_VALUE)?.[1]),
  ]),
);
const counties = group(await features(COUNTIES, "COUNTY"), (p) => titleCase(p.COUNTY));
if (constituencies.size !== 43) throw new Error(`expected 43 constituencies, got ${constituencies.size}`);
if (counties.size !== 26) throw new Error(`expected 26 counties, got ${counties.size}`);

const rows = [];
for (const [name, shape] of [...constituencies].sort(([a], [b]) => a.localeCompare(b))) {
  const [x0, y0, x1, y1] = shape.box;
  // Degrees of longitude are ~0.6 of latitude here; keep sample cells roughly square on the ground.
  const step = Math.sqrt(((x1 - x0) * (y1 - y0)) / (SAMPLES * 4)) || 0.001;
  const hits = new Map();
  let total = 0;
  for (let y = y0; y <= y1; y += step * 0.6) {
    for (let x = x0; x <= x1; x += step) {
      if (!inShape(x, y, shape)) continue;
      total++;
      for (const [county, c] of counties) {
        if (inShape(x, y, c)) {
          hits.set(county, (hits.get(county) ?? 0) + 1);
          break;
        }
      }
    }
  }
  const overlapping = [...hits]
    .filter(([, n]) => n / total >= MIN_SHARE)
    .map(([county]) => keyOf(county))
    .sort();
  rows.push({ key: keyOf(name), name, seats: seats.get(name), counties: overlapping });
  console.log(`${name}: ${overlapping.join(", ")} (${total} samples)`);
}

const body = rows
  .map(
    (r) =>
      `  { key: "${r.key}", name: "${r.name}", seats: ${r.seats}, counties: [${r.counties.map((c) => `"${c}"`).join(", ")}] },`,
  )
  .join("\n");
await writeFile(
  OUT,
  `// Generated by scripts/gen-constituency-counties.mjs from Tailte Éireann boundary data (CC BY 4.0).
// Do not edit by hand; run the script again instead.

import type { County } from "./geo";

export interface Constituency {
  /** Stable key stored on records, e.g. "dublin-bay-north". */
  key: string;
  /** Official name, shown in every language. */
  name: string;
  /** Number of TDs elected. */
  seats: number;
  /** Counties the constituency overlaps. */
  counties: readonly County[];
}

export const CONSTITUENCIES_2023: readonly Constituency[] = [
${body}
];
`,
);
console.log(`wrote ${rows.length} constituencies`);
