import { z } from "zod";
import type { County } from "./geo";

/**
 * The "Public data" tab of the data page: CSO statistics (PRD-0012, SPEC-0009 §3). The API builds
 * each section from CSO tables once a month and stores it; the page reads the stored sections.
 */

export const CSO_VIEWS = ["discrimination", "crime-trend", "crime-divisions", "asian-population"] as const;
export type CsoView = (typeof CSO_VIEWS)[number];

/** Equality and Discrimination survey tables: the share of each setting, by ethnicity (SPEC-0009 §2). */
export const DISCRIMINATION_SETTINGS = {
  workplace: "EQA10",
  "job-seeking": "EQA22",
  social: "EQA31",
  financial: "EQA40",
  education: "EQA49",
  housing: "EQA59",
  health: "EQA68",
  transport: "EQA77",
  "public-services": "EQA86",
  garda: "EQA95",
} as const;
export type DiscriminationSetting = keyof typeof DISCRIMINATION_SETTINGS;
export const DISCRIMINATION_SETTING_KEYS = Object.keys(DISCRIMINATION_SETTINGS) as DiscriminationSetting[];

/** Ethnicity, as the survey groups it (CSO labels; "not stated" is left out). */
export const ETHNICITIES = {
  all: "All ethnicities",
  "white-irish": "White Irish",
  "traveller-roma": "Irish Travellers/Roma",
  "other-white": "Other white ethnic backgrounds",
  asian: "Asian Irish/Asian Indian/Chinese/other Asian background",
  black: "Black Irish/black African/other black background",
  other: "Other ethnic backgrounds",
} as const;
export type Ethnicity = keyof typeof ETHNICITIES;
export const ETHNICITY_KEYS = Object.keys(ETHNICITIES) as Ethnicity[];

/** What people did after experiencing discrimination (table EQA105). */
export const DISCRIMINATION_ACTIONS = {
  verbal: "Verbal action",
  written: "Written action",
  complaint: "Made an official complaint",
  garda: "Contacted An Garda Síochána",
  legal: "Took legal action",
  none: "No action taken",
} as const;
export type DiscriminationAction = keyof typeof DISCRIMINATION_ACTIONS;
export const DISCRIMINATION_ACTION_KEYS = Object.keys(DISCRIMINATION_ACTIONS) as DiscriminationAction[];

/**
 * ICCS group 03 and the parts shown on their own (SPEC-0009 §2), by ICCS code. Matched by the
 * code at the end of the CSO label, since the labels differ in spacing between tables
 * (CJQ01 has "Threat to kill or cause serious harm  (0313 )").
 */
export const CRIME_CATEGORIES = {
  all: "03",
  "assault-harm": "034",
  "assault-other": "035",
  harassment: "033",
  threats: "0313",
} as const;
export type CrimeCategory = keyof typeof CRIME_CATEGORIES;
export const CRIME_CATEGORY_KEYS = Object.keys(CRIME_CATEGORIES) as CrimeCategory[];

/**
 * The 21 Garda divisions of the new operating model, as table CJQ10 names them (without
 * "Garda Division"). `counties` gives the display name; the others have their own (`garda.*`).
 */
export const GARDA_DIVISIONS = [
  { key: "louth-cavan-monaghan", cso: "Louth/Cavan/Monaghan", counties: ["louth", "cavan", "monaghan"] },
  { key: "donegal", cso: "Donegal", counties: ["donegal"] },
  { key: "galway", cso: "Galway", counties: ["galway"] },
  {
    key: "mayo-roscommon-longford",
    cso: "Mayo/Roscommon/Longford",
    counties: ["mayo", "roscommon", "longford"],
  },
  { key: "sligo-leitrim", cso: "Sligo/Leitrim", counties: ["sligo", "leitrim"] },
  { key: "cork-city", cso: "Cork City", counties: [] },
  { key: "cork-county", cso: "Cork County", counties: [] },
  { key: "kerry", cso: "Kerry", counties: ["kerry"] },
  { key: "limerick", cso: "Limerick", counties: ["limerick"] },
  { key: "clare-tipperary", cso: "Clare/Tipperary", counties: ["clare", "tipperary"] },
  { key: "kildare-carlow", cso: "Kildare/Carlow", counties: ["kildare", "carlow"] },
  { key: "waterford-kilkenny", cso: "Waterford/Kilkenny", counties: ["waterford", "kilkenny"] },
  // CJQ10 writes this one without the slash.
  { key: "laois-offaly", cso: "Laois Offaly", counties: ["laois", "offaly"] },
  { key: "meath-westmeath", cso: "Meath/Westmeath", counties: ["meath", "westmeath"] },
  { key: "wexford-wicklow", cso: "Wexford/Wicklow", counties: ["wexford", "wicklow"] },
  { key: "dmr-north", cso: "D.M.R. North", counties: [] },
  { key: "dmr-north-central", cso: "D.M.R. North Central", counties: [] },
  { key: "dmr-south", cso: "D.M.R. South", counties: [] },
  { key: "dmr-south-central", cso: "D.M.R. South Central", counties: [] },
  { key: "dmr-east", cso: "D.M.R. East", counties: [] },
  { key: "dmr-west", cso: "D.M.R. West", counties: [] },
] as const satisfies readonly { key: string; cso: string; counties: readonly County[] }[];
export type GardaDivision = (typeof GARDA_DIVISIONS)[number]["key"];
export const GARDA_DIVISION_KEYS = GARDA_DIVISIONS.map((d) => d.key) as GardaDivision[];

/** CSO tables behind each section. */
export const CSO_VIEW_TABLES: Record<CsoView, string[]> = {
  discrimination: ["EQA04", ...Object.values(DISCRIMINATION_SETTINGS), "EQA105"],
  "crime-trend": ["CJQ01"],
  "crime-divisions": ["CJQ10"],
  "asian-population": ["SAP2022T2T2CTY", "F5007"],
};

/** Asian people and everyone, in per cent; null when CSO gives no figure. */
export interface AsianVsAll {
  asian: number | null;
  all: number | null;
}

export interface CsoDiscrimination {
  /** Survey years, oldest first; the page shows the latest by default. */
  years: number[];
  byYear: Record<
    string,
    {
      /** Experienced discrimination in the previous two years (EQA04). */
      overall: Partial<Record<Ethnicity, number>>;
      /** Per setting; the base is every respondent, including "not applicable". */
      settings: Record<DiscriminationSetting, AsianVsAll>;
      /** Per action; the base is the people who experienced discrimination. */
      actions: Record<DiscriminationAction, AsianVsAll>;
    }
  >;
}

/** One calendar year; `quarters` < 4 means the year is not complete yet. */
export interface CsoYearValue {
  year: number;
  quarters: number;
  value: number;
}

export interface CsoCrimeTrend {
  series: Record<CrimeCategory, CsoYearValue[]>;
}

export interface CsoCrimeDivisions {
  /** Oldest first. */
  years: { year: number; quarters: number; values: Record<CrimeCategory, Record<GardaDivision, number>> }[];
}

export interface CsoAsianPopulation {
  year: number;
  counties: Record<County, { asian: number; total: number }>;
  asianTotal: number;
  /** "Asian or Asian Irish - Chinese", all citizenships (table F5007). */
  chinese: number;
}

export interface CsoViewData {
  discrimination: CsoDiscrimination;
  "crime-trend": CsoCrimeTrend;
  "crime-divisions": CsoCrimeDivisions;
  "asian-population": CsoAsianPopulation;
}

/** `GET /api/public/cso/:view` (SPEC-0009 §6). */
export interface CsoViewResponse<V extends CsoView = CsoView> {
  view: V;
  data: CsoViewData[V];
  /** Latest `updated` of the source tables, ISO 8601. */
  sourceUpdated: string;
  fetchedAt: string;
  tables: string[];
}

export const csoViewParamsSchema = z.object({ view: z.enum(CSO_VIEWS) });
