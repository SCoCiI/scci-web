/**
 * Reads JSON-stat 2.0 datasets from the CSO (SPEC-0009 §5.1). Dimensions and categories are found
 * by their English labels, never by position: the same dimension is ordered differently in
 * different tables (e.g. Ethnicity in EQA04 and EQA95).
 */

export class CsoParseError extends Error {
  constructor(
    readonly table: string,
    readonly detail: string,
  ) {
    super(`${table}: ${detail}`);
  }
}

interface RawDimension {
  label?: string;
  category: { index: string[] | Record<string, number>; label?: Record<string, string> };
}
interface RawDataset {
  class?: string;
  updated?: string;
  id: string[];
  size: number[];
  dimension: Record<string, RawDimension>;
  value: (number | null)[] | Record<string, number | null>;
}

/** Labels are compared with runs of spaces collapsed (CSO has "Mayo  County Council"). */
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

interface Dimension {
  id: string;
  label: string;
  /** Category codes in index order. */
  codes: string[];
  /** Normalised label → position. */
  byLabel: Map<string, number>;
  labels: string[];
}

export class Cube {
  readonly updated: Date;
  private readonly dims: Dimension[];
  private readonly values: RawDataset["value"];

  constructor(
    readonly table: string,
    raw: unknown,
  ) {
    const d = raw as RawDataset;
    if (!d || typeof d !== "object" || !Array.isArray(d.id) || !Array.isArray(d.size) || !d.dimension) {
      throw new CsoParseError(table, "not a JSON-stat dataset");
    }
    const updated = new Date(d.updated ?? "");
    if (Number.isNaN(updated.getTime())) throw new CsoParseError(table, "no updated date");
    this.updated = updated;
    this.values = d.value;
    this.dims = d.id.map((id, i) => {
      const raw = d.dimension[id];
      if (!raw) throw new CsoParseError(table, `dimension ${id} missing`);
      const index = raw.category.index;
      const codes = Array.isArray(index)
        ? index
        : Object.entries(index)
            .sort((a, b) => a[1] - b[1])
            .map(([code]) => code);
      if (codes.length !== d.size[i]) throw new CsoParseError(table, `dimension ${id} size mismatch`);
      const labels = codes.map((c) => norm(raw.category.label?.[c] ?? c));
      return {
        id,
        label: norm(raw.label ?? id),
        codes,
        labels,
        byLabel: new Map(labels.map((l, p) => [l, p])),
      };
    });
  }

  /** The dimension whose label matches (exactly, or by a pattern). */
  private dim(match: string | RegExp): Dimension {
    const found = this.dims.find((d) =>
      typeof match === "string" ? d.label === match : match.test(d.label),
    );
    if (!found) throw new CsoParseError(this.table, `no dimension ${String(match)}`);
    return found;
  }

  /** Every dimension's label and category labels, in table order. */
  dimensions(): { label: string; categories: string[] }[] {
    return this.dims.map((d) => ({ label: d.label, categories: [...d.labels] }));
  }

  /** Category labels of a dimension, in table order. */
  labels(dimension: string | RegExp): string[] {
    return [...this.dim(dimension).labels];
  }

  /**
   * The value at the given categories. Every dimension with more than one category must be named;
   * single-category ones (Statistic, a one-year Year) may be left out.
   */
  get(selection: [dimension: string | RegExp, category: string][]): number | null {
    const chosen = new Map<Dimension, number>();
    for (const [dimension, category] of selection) {
      const d = this.dim(dimension);
      const pos = d.byLabel.get(norm(category));
      if (pos === undefined) throw new CsoParseError(this.table, `no category "${category}" in ${d.label}`);
      chosen.set(d, pos);
    }
    let offset = 0;
    for (const d of this.dims) {
      let pos = chosen.get(d);
      if (pos === undefined) {
        if (d.codes.length !== 1) throw new CsoParseError(this.table, `dimension ${d.label} not chosen`);
        pos = 0;
      }
      offset = offset * d.codes.length + pos;
    }
    const v = Array.isArray(this.values) ? this.values[offset] : this.values[String(offset)];
    return typeof v === "number" ? v : null;
  }

  /** Like get, but a missing figure is a parse error (for figures the page cannot do without). */
  require(selection: [dimension: string | RegExp, category: string][]): number {
    const v = this.get(selection);
    if (v === null) {
      throw new CsoParseError(this.table, `no value at ${selection.map(([, c]) => c).join(" / ")}`);
    }
    return v;
  }
}
