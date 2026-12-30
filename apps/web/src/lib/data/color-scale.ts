/**
 * Colour classes of the data page map (SPEC-0008 §8.7). Areas without records are grey and in no
 * class. Up to a maximum of 5 each number is its own class; above that, 5 classes with round edges.
 */

export const NO_DATA_COLOR = "#d4d4d4"; // neutral-300
/** Light to dark, from the brand scale. */
export const CLASS_COLORS = ["#b5ded5", "#7cc2b5", "#249087", "#18605a", "#0f403b"] as const;

export interface ColorClass {
  min: number;
  /** Inclusive; null for the open top class ("11+"). */
  max: number | null;
  color: string;
}

const NICE = [1, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10];
/** The smallest "round" number ≥ n: 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100… */
function niceCeil(n: number): number {
  if (n <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  for (const m of NICE) {
    const v = m * p;
    if (v >= n && Number.isInteger(v)) return v;
  }
  return 10 * p;
}

export function colorClasses(max: number): ColorClass[] {
  if (max <= 0) return [];
  if (max <= 5) {
    const colors = CLASS_COLORS.slice(5 - max);
    return Array.from({ length: max }, (_, i) => ({ min: i + 1, max: i + 1, color: colors[i]! }));
  }
  // Upper edges of the first four classes, growing roughly geometrically towards max.
  const edges: number[] = [];
  let prev = 1;
  for (let i = 1; i <= 4; i++) {
    const target = Math.max(prev + 1, niceCeil(Math.pow(max, i / 5)));
    edges.push(Math.min(target, max - 1));
    prev = edges.at(-1)!;
  }
  const uniq = [...new Set(edges)].filter((e) => e < max);
  const classes: ColorClass[] = [];
  let min = 1;
  for (const e of uniq) {
    classes.push({ min, max: e, color: "" });
    min = e + 1;
  }
  classes.push({ min, max: null, color: "" });
  const colors = CLASS_COLORS.slice(CLASS_COLORS.length - classes.length);
  return classes.map((c, i) => ({ ...c, color: colors[i]! }));
}

export function colorOf(count: number, classes: ColorClass[]): string {
  if (count <= 0) return NO_DATA_COLOR;
  return classes.find((c) => count >= c.min && (c.max === null || count <= c.max))?.color ?? NO_DATA_COLOR;
}

/** Rounds to two significant figures: 1,512 → 1,500; 82,765 → 83,000. */
const roundTwo = (v: number) => {
  if (v < 10) return Math.round(v);
  const r = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / r) * r;
};

/**
 * Classes that split the areas into groups of about the same size, with round edges (SPEC-0009
 * §8.4). For CSO counts in the hundreds or thousands, where colorClasses would put nearly every
 * area in its top class. Few distinct values fall back to colorClasses.
 */
export function quantileClasses(values: number[], n = CLASS_COLORS.length): ColorClass[] {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (new Set(sorted).size <= n) return colorClasses(sorted.at(-1) ?? 0);
  const edges: number[] = [];
  for (let i = 1; i < n; i++) {
    const edge = roundTwo(sorted[Math.max(0, Math.ceil((i * sorted.length) / n) - 1)]!);
    if (edge >= 1 && edge < sorted.at(-1)! && (edges.length === 0 || edge > edges.at(-1)!)) edges.push(edge);
  }
  const classes: ColorClass[] = [];
  let min = 1;
  for (const e of edges) {
    classes.push({ min, max: e, color: "" });
    min = e + 1;
  }
  classes.push({ min, max: null, color: "" });
  const colors = CLASS_COLORS.slice(CLASS_COLORS.length - classes.length);
  return classes.map((c, i) => ({ ...c, color: colors[i]! }));
}
