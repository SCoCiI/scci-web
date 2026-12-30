import {
  CONSTITUENCIES_2023,
  COUNTIES,
  currentIrishYear,
  RECORDS_FIRST_YEAR,
  type RecordsBy,
} from "@scci/shared";

/** View of the "Our records" tab, read from the address (SPEC-0008 §8.3). */
export interface RecordsView {
  year: number | "all";
  by: RecordsBy;
}

/** Invalid or missing values fall back to this year, by county. */
export function parseView(params: { get(name: string): string | null }, now = new Date()): RecordsView {
  const rawYear = params.get("year");
  const thisYear = currentIrishYear(now);
  const n = Number(rawYear);
  const year =
    rawYear === "all"
      ? "all"
      : /^\d{4}$/.test(rawYear ?? "") && n >= RECORDS_FIRST_YEAR && n <= thisYear
        ? n
        : thisYear;
  const by = params.get("by") === "constituency" ? "constituency" : "county";
  return { year, by };
}

/** Query string for a view, leaving out the defaults. */
export function viewQuery(view: RecordsView, now = new Date()): string {
  const q = new URLSearchParams({ tab: "records" });
  if (view.year !== currentIrishYear(now)) q.set("year", String(view.year));
  if (view.by !== "county") q.set("by", view.by);
  return q.toString();
}

export interface AreaRow {
  key: string;
  name: string;
  /** English name, when the shown one is a translation. */
  english?: string;
  count: number;
}

/** Every area of a view, with its count (0 when absent). */
export function areaRows(
  by: RecordsBy,
  counts: Record<string, number>,
  countyName: (key: string) => string,
  countyEnglish: (key: string) => string,
): AreaRow[] {
  if (by === "constituency") {
    return CONSTITUENCIES_2023.map((c) => ({ key: c.key, name: c.name, count: counts[c.key] ?? 0 }));
  }
  return COUNTIES.map((key) => {
    const name = countyName(key);
    const english = countyEnglish(key);
    return { key, name, english: english !== name ? english : undefined, count: counts[key] ?? 0 };
  });
}

export type SortOrder = "count" | "name";

/** Table rows: areas with records only, by count (ties by name) or by name (SPEC-0008 §8.8). */
export function tableRows(rows: AreaRow[], order: SortOrder, locale: string): AreaRow[] {
  const collator = new Intl.Collator(locale);
  const byName = (a: AreaRow, b: AreaRow) => collator.compare(a.english ?? a.name, b.english ?? b.name);
  return rows
    .filter((r) => r.count > 0)
    .sort((a, b) => (order === "count" ? b.count - a.count || byName(a, b) : byName(a, b)));
}
