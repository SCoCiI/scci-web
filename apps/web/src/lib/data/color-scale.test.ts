import { describe, expect, it } from "vitest";
import { CLASS_COLORS, colorClasses, colorOf, NO_DATA_COLOR, quantileClasses } from "./color-scale";

const ranges = (max: number) => colorClasses(max).map((c) => [c.min, c.max]);

describe("colour classes", () => {
  it("has no class without records", () => {
    expect(colorClasses(0)).toEqual([]);
    expect(colorOf(0, colorClasses(0))).toBe(NO_DATA_COLOR);
  });

  it("gives each number its own class up to 5, darkest at the top", () => {
    expect(ranges(1)).toEqual([[1, 1]]);
    expect(ranges(3)).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    expect(colorClasses(3).at(-1)!.color).toBe(CLASS_COLORS.at(-1));
    expect(colorClasses(5).map((c) => c.color)).toEqual([...CLASS_COLORS]);
  });

  it("uses 5 classes with round edges above 5, covering every count", () => {
    for (const max of [6, 7, 9, 12, 25, 48, 100, 333, 1200]) {
      const classes = colorClasses(max);
      expect(classes.length).toBeLessThanOrEqual(5);
      expect(classes[0]!.min).toBe(1);
      expect(classes.at(-1)!.max).toBeNull();
      for (let i = 1; i < classes.length; i++) expect(classes[i]!.min).toBe(classes[i - 1]!.max! + 1);
      for (let n = 1; n <= max; n++) expect(colorOf(n, classes)).not.toBe(NO_DATA_COLOR);
      expect(colorOf(max, classes)).toBe(CLASS_COLORS.at(-1));
    }
    expect(ranges(12)).toEqual([
      [1, 2],
      [3, 3],
      [4, 5],
      [6, 8],
      [9, null],
    ]);
  });

  it("splits large counts into groups of about equal size with round edges (SPEC-0009 §8.4)", () => {
    // 2025 incidents of the 21 Garda divisions.
    const divisions = [
      2012, 1873, 1671, 1617, 1512, 1498, 1258, 1150, 1146, 1143, 1129, 1042, 965, 947, 932, 904, 889, 848,
      841, 621, 510,
    ];
    const classes = quantileClasses(divisions);
    expect(classes).toHaveLength(5);
    expect(classes.map((c) => c.max)).toEqual([890, 970, 1100, 1500, null]);
    // Every class holds some divisions, and each division has a colour.
    for (const c of classes) {
      expect(divisions.some((v) => v >= c.min && (c.max === null || v <= c.max))).toBe(true);
    }
    expect(divisions.every((v) => colorOf(v, classes) !== NO_DATA_COLOR)).toBe(true);
  });

  it("falls back to the plain classes when there are few distinct values", () => {
    expect(quantileClasses([3, 3, 1])).toEqual(colorClasses(3));
    expect(quantileClasses([])).toEqual([]);
  });
});
