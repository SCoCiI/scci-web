// Writes small copies of the CSO tables used by the public data tab, for the API tests
// (SPEC-0009 §10): apps/api/test/fixtures/cso/<table>.json
//
// Run by hand when the tables change:  node scripts/trim-cso-fixture.mjs
//
// Large tables keep only recent quarters and the offence categories the page shows; the
// structure (dimension ids, labels, order) is the real one.

import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset";
const OUT = "apps/api/test/fixtures/cso";
const OFFENCES = /\(\s*(03|0313|033|034|035)\s*\)$/;
const RECENT = (q) => q >= "2024Q1";

/** Table → which categories to keep, by dimension label. Dimensions not named are kept whole. */
const TABLES = {
  EQA04: {},
  EQA10: {},
  EQA22: {},
  EQA31: {},
  EQA40: {},
  EQA49: {},
  EQA59: {},
  EQA68: {},
  EQA77: {},
  EQA86: {},
  EQA95: {},
  EQA105: {},
  CJQ01: { Quarter: RECENT, "Type of Offence": (l) => OFFENCES.test(l) },
  CJQ10: { Quarter: RECENT, "Type of Offence": (l) => OFFENCES.test(l) },
  SAP2022T2T2CTY: {},
  F5007: { Citizenship: (l) => l === "All citizenships" || l === "China" },
};

function trim(d, keep) {
  const dims = d.id.map((id) => {
    const cat = d.dimension[id].category;
    const codes = Array.isArray(cat.index)
      ? cat.index
      : Object.keys(cat.index).sort((a, b) => cat.index[a] - cat.index[b]);
    const test = keep[d.dimension[id].label];
    const kept = codes.map((c, i) => [c, i]).filter(([c]) => !test || test(cat.label?.[c] ?? c));
    return { id, codes, kept };
  });
  const value = Array.isArray(d.value) ? d.value : d.id.length && d.value;
  const at = (pos) => (Array.isArray(value) ? value[pos] : (value[String(pos)] ?? null));
  const out = [];
  const walk = (i, offset) => {
    if (i === dims.length) return void out.push(at(offset) ?? null);
    for (const [, p] of dims[i].kept) walk(i + 1, offset * dims[i].codes.length + p);
  };
  walk(0, 0);
  for (const { id, kept } of dims) {
    const cat = d.dimension[id].category;
    const codes = kept.map(([c]) => c);
    cat.index = codes;
    if (cat.label) cat.label = Object.fromEntries(codes.map((c) => [c, cat.label[c]]));
  }
  return { ...d, size: dims.map((x) => x.kept.length), value: out, extension: undefined, link: undefined };
}

await mkdir(OUT, { recursive: true });
for (const [table, keep] of Object.entries(TABLES)) {
  const res = await fetch(`${BASE}/${table}/JSON-stat/2.0/en`);
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
  const trimmed = trim(await res.json(), keep);
  await writeFile(`${OUT}/${table}.json`, `${JSON.stringify(trimmed)}\n`);
  console.log(`${table}: ${trimmed.value.length} values`);
}
