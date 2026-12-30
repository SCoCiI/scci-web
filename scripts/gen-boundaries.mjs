// Generates the area outlines of the public data page (SPEC-0008 §6):
//
//   apps/web/public/geo/counties-2019.json        26 counties
//   apps/web/public/geo/constituencies-2023.json  43 Dáil constituencies
//
// Run by hand when the data changes:  node scripts/gen-boundaries.mjs
//
// Same sources as gen-constituency-counties.mjs (Tailte Éireann, CC BY 4.0). Outlines are simplified
// on the server (maxAllowableOffset, in degrees) and keep only `key`, matching COUNTIES and
// CONSTITUENCIES_2023 in packages/shared.

import { writeFile } from "node:fs/promises";

const SERVICE = "https://services-eu1.arcgis.com/FH5XCsx8rYXqnjF5/arcgis/rest/services";
const LAYERS = [
  {
    out: "counties-2019.json",
    url: `${SERVICE}/Counties___OSi_National_Statutory_Boundaries___Generalised_20m/FeatureServer/0`,
    field: "COUNTY",
    expect: 26,
  },
  {
    out: "constituencies-2023.json",
    url: `${SERVICE}/ConstituencyBoundariesUngeneralised_National_Electoral_Boundaries_2023/FeatureServer/0`,
    field: "ENG_NAME_VALUE",
    expect: 43,
  },
];
const OFFSET = 0.0005;
const PRECISION = 4;

const keyOf = (name) =>
  name
    .replace(/\s*\(\d+\)\s*$/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

for (const layer of LAYERS) {
  const features = [];
  for (let offset = 0; ; offset += 1000) {
    const url =
      `${layer.url}/query?where=1%3D1&outFields=${layer.field}&outSR=4326` +
      `&maxAllowableOffset=${OFFSET}&geometryPrecision=${PRECISION}` +
      `&resultOffset=${offset}&resultRecordCount=1000&f=geojson`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const page = await res.json();
    features.push(...page.features);
    if (page.features.length < 1000) break;
  }
  // One MultiPolygon per area (some areas come as several features).
  const areas = new Map();
  for (const f of features) {
    if (!f.geometry) continue;
    const key = keyOf(f.properties[layer.field]);
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    areas.set(key, [...(areas.get(key) ?? []), ...polys]);
  }
  if (areas.size !== layer.expect)
    throw new Error(`${layer.out}: expected ${layer.expect}, got ${areas.size}`);
  const json = {
    type: "FeatureCollection",
    features: [...areas]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, coordinates]) => ({
        type: "Feature",
        properties: { key },
        geometry: { type: "MultiPolygon", coordinates },
      })),
  };
  const path = new URL(`../apps/web/public/geo/${layer.out}`, import.meta.url);
  await writeFile(path, JSON.stringify(json));
  console.log(`${layer.out}: ${areas.size} areas, ${JSON.stringify(json).length} bytes`);
}
