import { describe, expect, it } from "vitest";
import { CLASS_COLORS, colorClasses, colorOf, NO_DATA_COLOR } from "./color-scale";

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
});
