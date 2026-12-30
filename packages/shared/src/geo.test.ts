import { describe, expect, it } from "vitest";
import { CONSTITUENCIES_2023, COUNTIES, constituenciesOf, getConstituency } from "./geo";

// SPEC-0007 §4

describe("constituencies", () => {
  it("has the 43 constituencies of 2023, each in at least one county", () => {
    expect(CONSTITUENCIES_2023).toHaveLength(43);
    expect(new Set(CONSTITUENCIES_2023.map((c) => c.key)).size).toBe(43);
    for (const c of CONSTITUENCIES_2023) {
      expect(c.counties.length).toBeGreaterThan(0);
      for (const county of c.counties) expect(COUNTIES).toContain(county);
    }
    expect(CONSTITUENCIES_2023.reduce((n, c) => n + c.seats, 0)).toBe(174);
  });

  it("gives every county at least one constituency", () => {
    for (const county of COUNTIES) expect(constituenciesOf(county).length).toBeGreaterThan(0);
  });

  it("lists the constituencies of a county by name", () => {
    expect(constituenciesOf("dublin")).toHaveLength(12);
    expect(constituenciesOf("carlow").map((c) => c.key)).toEqual(["carlow-kilkenny"]);
    // Constituencies that cross county lines appear under both.
    expect(constituenciesOf("meath").map((c) => c.key)).toContain("louth");
    expect(getConstituency("dun-laoghaire")?.name).toBe("Dún Laoghaire");
  });
});
