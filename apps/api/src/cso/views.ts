import {
  COUNTIES,
  CRIME_CATEGORIES,
  CRIME_CATEGORY_KEYS,
  DISCRIMINATION_ACTION_KEYS,
  DISCRIMINATION_ACTIONS,
  DISCRIMINATION_SETTING_KEYS,
  DISCRIMINATION_SETTINGS,
  ETHNICITIES,
  ETHNICITY_KEYS,
  GARDA_DIVISIONS,
  type AsianVsAll,
  type County,
  type CrimeCategory,
  type CsoAsianPopulation,
  type CsoCrimeDivisions,
  type CsoCrimeTrend,
  type CsoDiscrimination,
  type CsoView,
  type CsoViewData,
  type CsoYearValue,
  type GardaDivision,
} from "@scci/shared";
import { CsoParseError, type Cube } from "./jsonstat.js";

/**
 * Builds the sections of the public data tab from CSO tables (SPEC-0009 §5.4). Pure functions:
 * the tables come in, the stored section comes out; any surprise in the tables is a CsoParseError.
 */

type Tables = Record<string, Cube>;

const table = (tables: Tables, code: string) => {
  const cube = tables[code];
  if (!cube) throw new CsoParseError(code, "table not loaded");
  return cube;
};

const EXPERIENCED = /^experienced/i;

/**
 * Some setting tables split the setting further (social: shops, pubs, gyms…) and add an
 * "All experiences of …" total; the page shows the total.
 */
function totalsOf(cube: Cube, chosen: string | RegExp): [string, string][] {
  const named = (label: string) =>
    label === "Statistic" ||
    label === "Year" ||
    label === "Ethnicity" ||
    (typeof chosen === "string" ? label === chosen : chosen.test(label));
  return cube
    .dimensions()
    .filter((d) => !named(d.label) && d.categories.length > 1)
    .map((d) => {
      const total = d.categories.find((c) => /^All /i.test(c));
      if (!total) throw new CsoParseError(cube.table, `no total in ${d.label}`);
      return [d.label, total];
    });
}
const ASIAN = ETHNICITIES.asian;
const ALL = ETHNICITIES.all;

function discrimination(tables: Tables): CsoDiscrimination {
  const overall = table(tables, "EQA04");
  const years = overall
    .labels("Year")
    .map(Number)
    .sort((a, b) => a - b);
  const pair = (cube: Cube, year: string, dim: string | RegExp, category: string): AsianVsAll => {
    // A setting table may not have every survey year yet.
    if (!cube.labels("Year").includes(year)) return { asian: null, all: null };
    const at = (ethnicity: string) =>
      cube.get([["Year", year], [dim, category], ["Ethnicity", ethnicity], ...totalsOf(cube, dim)]);
    return { asian: at(ASIAN), all: at(ALL) };
  };
  const byYear: CsoDiscrimination["byYear"] = {};
  for (const y of years) {
    const year = String(y);
    const shares: CsoDiscrimination["byYear"][string]["overall"] = {};
    for (const key of ETHNICITY_KEYS) {
      const v = overall.get([
        ["Year", year],
        [EXPERIENCED, "Yes"],
        ["Ethnicity", ETHNICITIES[key]],
      ]);
      if (v !== null) shares[key] = v;
    }
    const settings = Object.fromEntries(
      DISCRIMINATION_SETTING_KEYS.map((s) => [
        s,
        pair(table(tables, DISCRIMINATION_SETTINGS[s]), year, EXPERIENCED, "Yes"),
      ]),
    ) as CsoDiscrimination["byYear"][string]["settings"];
    const actionsCube = table(tables, "EQA105");
    const actions = Object.fromEntries(
      DISCRIMINATION_ACTION_KEYS.map((a) => [
        a,
        pair(actionsCube, year, "Action Taken", DISCRIMINATION_ACTIONS[a]),
      ]),
    ) as CsoDiscrimination["byYear"][string]["actions"];
    byYear[year] = { overall: shares, settings, actions };
  }
  return { years, byYear };
}

/** Quarter labels ("2025Q3") grouped by year, oldest first. */
function quartersByYear(cube: Cube): [year: number, quarters: string[]][] {
  const groups = new Map<number, string[]>();
  for (const q of cube.labels("Quarter")) {
    const m = /^(\d{4})Q[1-4]$/.exec(q);
    if (!m) throw new CsoParseError(cube.table, `unexpected quarter "${q}"`);
    const year = Number(m[1]);
    groups.set(year, [...(groups.get(year) ?? []), q]);
  }
  return [...groups].sort((a, b) => a[0] - b[0]);
}

/** The offence label ending in "(<code>)", spaces allowed inside the brackets. */
function offenceLabels(cube: Cube): Record<CrimeCategory, string> {
  const labels = cube.labels(OFFENCE);
  return Object.fromEntries(
    CRIME_CATEGORY_KEYS.map((key) => {
      const code = CRIME_CATEGORIES[key];
      const label = labels.find((l) => new RegExp(`\\(\\s*${code}\\s*\\)$`).test(l));
      if (!label) throw new CsoParseError(cube.table, `no offence ${code}`);
      return [key, label];
    }),
  ) as Record<CrimeCategory, string>;
}

const OFFENCE = "Type of Offence";

function crimeTrend(tables: Tables): CsoCrimeTrend {
  const cube = table(tables, "CJQ01");
  const offence = offenceLabels(cube);
  const years = quartersByYear(cube);
  const series = {} as Record<CrimeCategory, CsoYearValue[]>;
  for (const key of CRIME_CATEGORY_KEYS) {
    series[key] = years.flatMap(([year, quarters]) => {
      const values = quarters
        .map((q) =>
          cube.get([
            ["Quarter", q],
            [OFFENCE, offence[key]],
          ]),
        )
        .filter((v): v is number => v !== null);
      return values.length
        ? [{ year, quarters: values.length, value: values.reduce((a, b) => a + b, 0) }]
        : [];
    });
  }
  return { series };
}

const DIVISION = "Garda Division";

function crimeDivisions(tables: Tables): CsoCrimeDivisions {
  const cube = table(tables, "CJQ10");
  // A new or renamed division must not disappear silently from the map.
  const expected = new Set(GARDA_DIVISIONS.map((d) => `${d.cso} Garda Division`));
  const found = cube.labels(DIVISION);
  const unknown = found.filter((l) => !expected.has(l));
  if (unknown.length || found.length !== expected.size) {
    throw new CsoParseError(cube.table, `divisions changed: ${unknown.join(", ") || "some missing"}`);
  }
  const offence = offenceLabels(cube);
  const years = quartersByYear(cube).map(([year, quarters]) => {
    let complete = 0;
    const values = {} as Record<CrimeCategory, Record<GardaDivision, number>>;
    for (const key of CRIME_CATEGORY_KEYS) {
      values[key] = {} as Record<GardaDivision, number>;
      for (const d of GARDA_DIVISIONS) {
        let sum = 0;
        let seen = 0;
        for (const q of quarters) {
          const v = cube.get([
            ["Quarter", q],
            [DIVISION, `${d.cso} Garda Division`],
            [OFFENCE, offence[key]],
          ]);
          if (v !== null) {
            sum += v;
            seen++;
          }
        }
        values[key][d.key] = sum;
        if (key === "all") complete = Math.max(complete, seen);
      }
    }
    return { year, quarters: complete, values };
  });
  return { years: years.filter((y) => y.quarters > 0) };
}

/** Local authorities of the 2022 census, by county (Dublin, Cork and Galway have several). */
const authorityCounty = (label: string): County | "state" | null => {
  if (label === "Ireland") return "state";
  if (/^(Dublin City|Dún Laoghaire Rathdown|Fingal|South Dublin) /.test(label)) return "dublin";
  const name = label
    .replace(/ (City & County|County|City) Council$/, "")
    .toLowerCase()
    .replace(/\s+/g, "-");
  return (COUNTIES as readonly string[]).includes(name) ? (name as County) : null;
};

function asianPopulation(tables: Tables): CsoAsianPopulation {
  const census = table(tables, "SAP2022T2T2CTY");
  const area = "Administrative Counties";
  const counties = Object.fromEntries(
    COUNTIES.map((c) => [c, { asian: 0, total: 0 }]),
  ) as CsoAsianPopulation["counties"];
  const seen = new Set<County>();
  let asianTotal: number | null = null;
  for (const label of census.labels(area)) {
    const county = authorityCounty(label);
    if (!county) throw new CsoParseError(census.table, `unknown local authority "${label}"`);
    const at = (ethnicity: string) =>
      census.require([
        ["Ethnicity", ethnicity],
        [area, label],
      ]);
    if (county === "state") {
      asianTotal = at("Asian or Asian Irish");
      continue;
    }
    counties[county].asian += at("Asian or Asian Irish");
    counties[county].total += at("Total");
    seen.add(county);
  }
  if (seen.size !== COUNTIES.length) throw new CsoParseError(census.table, "a county has no local authority");
  if (asianTotal === null) throw new CsoParseError(census.table, "no Ireland row");

  const ethnic = table(tables, "F5007");
  const chinese = ethnic.require([
    ["Ethnicity", "Asian or Asian Irish - Chinese"],
    ["Citizenship", "All citizenships"],
  ]);
  const year = Number(census.labels("Census Year")[0]);
  return { year, counties, asianTotal, chinese };
}

const BUILDERS: { [V in CsoView]: (tables: Tables) => CsoViewData[V] } = {
  discrimination,
  "crime-trend": crimeTrend,
  "crime-divisions": crimeDivisions,
  "asian-population": asianPopulation,
};

export function buildView<V extends CsoView>(view: V, tables: Tables): CsoViewData[V] {
  return BUILDERS[view](tables);
}
