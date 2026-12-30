import { CONSTITUENCIES_2023, type Constituency } from "./geo-constituencies-2023";

/**
 * Counties of the Republic of Ireland and Dáil constituencies (SPEC-0007 §4). County names are in
 * the back-office message files (counties.<key>); constituencies keep their official English names.
 */

export const COUNTIES = [
  "carlow",
  "cavan",
  "clare",
  "cork",
  "donegal",
  "dublin",
  "galway",
  "kerry",
  "kildare",
  "kilkenny",
  "laois",
  "leitrim",
  "limerick",
  "longford",
  "louth",
  "mayo",
  "meath",
  "monaghan",
  "offaly",
  "roscommon",
  "sligo",
  "tipperary",
  "waterford",
  "westmeath",
  "wexford",
  "wicklow",
] as const;
export type County = (typeof COUNTIES)[number];

/** Boundary revision stored with each record, so a later revision leaves old records intact. */
export const CONSTITUENCY_VERSION = "2023";

export { CONSTITUENCIES_2023, type Constituency };

const BY_KEY = new Map(CONSTITUENCIES_2023.map((c) => [c.key, c]));

export const getConstituency = (key: string) => BY_KEY.get(key);

/** Constituencies overlapping a county, by name. */
export const constituenciesOf = (county: string): Constituency[] =>
  CONSTITUENCIES_2023.filter((c) => (c.counties as readonly string[]).includes(county)).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
