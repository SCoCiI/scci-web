import {
  CRIME_CATEGORY_KEYS,
  GARDA_DIVISIONS,
  type County,
  type CrimeCategory,
  type CsoCrimeDivisions,
  type GardaDivision,
} from "@scci/shared";

/** Pure helpers of the "Public data" tab (SPEC-0009 §8), unit-tested. */

export type DataTab = "records" | "public";

/** `?tab=`: our records when visible and not asked otherwise; the public tab is always there. */
export function parseTab(value: string | null | undefined, recordsVisible: boolean): DataTab {
  if (value === "public" || !recordsVisible) return "public";
  return "records";
}

export interface PublicView {
  crime: CrimeCategory;
  /** Year of the division map; null = the latest complete year. */
  year: number | null;
}

export function parsePublicView(params: URLSearchParams): PublicView {
  const crime = params.get("crime");
  const year = Number(params.get("year"));
  return {
    crime: (CRIME_CATEGORY_KEYS as string[]).includes(crime ?? "") ? (crime as CrimeCategory) : "all",
    year: Number.isInteger(year) && year > 2000 ? year : null,
  };
}

/** The division map's year: the one asked for if there is data, else the latest complete one. */
export function divisionYear(data: CsoCrimeDivisions, asked: number | null) {
  const found = asked === null ? undefined : data.years.find((y) => y.year === asked);
  if (found) return found;
  return [...data.years].reverse().find((y) => y.quarters === 4) ?? data.years.at(-1) ?? null;
}

/**
 * Display name of a Garda division: the counties' names joined ("Louth / Cavan / Monaghan"), or
 * its own name for Cork City, Cork County and the Dublin divisions.
 */
export function divisionName(
  key: GardaDivision,
  county: (k: County) => string,
  own: (k: GardaDivision) => string,
): string {
  const d = GARDA_DIVISIONS.find((x) => x.key === key);
  if (!d || d.counties.length === 0) return own(key);
  return d.counties.map((c) => county(c)).join(" / ");
}

/** CSO's English name of a division, e.g. "Louth/Cavan/Monaghan". */
export const divisionEnglish = (key: GardaDivision) => GARDA_DIVISIONS.find((d) => d.key === key)?.cso ?? key;

const STEPS = [1, 2, 2.5, 5, 10];
/** A round top for an axis and the ticks below it: 0, 10, 20 … or 0, 5,000, 10,000 … */
export function niceScale(max: number, wanted = 4): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const rough = max / wanted;
  const p = 10 ** Math.floor(Math.log10(rough));
  const step = (STEPS.find((s) => s * p >= rough) ?? 10) * p;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { top, ticks };
}

/** Rows in descending order of a value, nulls last; `pinned` stays first. */
export function sortDesc<T>(rows: T[], value: (r: T) => number | null, pinned?: (r: T) => boolean): T[] {
  const score = (r: T) => value(r) ?? -1;
  return [...rows].sort((a, b) => {
    if (pinned?.(a) !== pinned?.(b)) return pinned?.(a) ? -1 : 1;
    return score(b) - score(a);
  });
}
