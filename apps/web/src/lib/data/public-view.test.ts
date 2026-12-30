import type { CsoCrimeDivisions } from "@scci/shared";
import { describe, expect, it } from "vitest";
import { divisionName, divisionYear, niceScale, parsePublicView, parseTab, sortDesc } from "./public-view";

describe("public data tab (SPEC-0009 §8)", () => {
  it("picks the tab", () => {
    expect(parseTab(null, true)).toBe("records");
    expect(parseTab("public", true)).toBe("public");
    expect(parseTab("records", false)).toBe("public");
    expect(parseTab(undefined, false)).toBe("public");
  });

  it("reads the view from the address, falling back on bad values", () => {
    expect(parsePublicView(new URLSearchParams("crime=harassment&year=2024"))).toEqual({
      crime: "harassment",
      year: 2024,
    });
    expect(parsePublicView(new URLSearchParams("crime=nope&year=abc"))).toEqual({ crime: "all", year: null });
  });

  it("shows the latest complete year unless another one is asked for", () => {
    const year = (y: number, quarters: number) =>
      ({ year: y, quarters, values: {} }) as CsoCrimeDivisions["years"][0];
    const data = { years: [year(2024, 4), year(2025, 4), year(2026, 3)] };
    expect(divisionYear(data, null)?.year).toBe(2025);
    expect(divisionYear(data, 2026)?.year).toBe(2026);
    expect(divisionYear(data, 1999)?.year).toBe(2025);
    expect(divisionYear({ years: [] }, null)).toBeNull();
  });

  it("names divisions from their counties, or by their own name", () => {
    const county = (k: string) => k.toUpperCase();
    const own = (k: string) => `own:${k}`;
    expect(divisionName("louth-cavan-monaghan", county, own)).toBe("LOUTH / CAVAN / MONAGHAN");
    expect(divisionName("dmr-north-central", county, own)).toBe("own:dmr-north-central");
  });

  it("rounds axes", () => {
    expect(niceScale(34)).toEqual({ top: 40, ticks: [0, 10, 20, 30, 40] });
    expect(niceScale(25357)).toEqual({ top: 30000, ticks: [0, 10000, 20000, 30000] });
    expect(niceScale(0)).toEqual({ top: 1, ticks: [0, 1] });
  });

  it("sorts high to low with a pinned row first and missing values last", () => {
    const rows = [
      { k: "a", v: 3 },
      { k: "all", v: 22 },
      { k: "b", v: null },
      { k: "c", v: 49 },
    ];
    expect(
      sortDesc(
        rows,
        (r) => r.v,
        (r) => r.k === "all",
      ).map((r) => r.k),
    ).toEqual(["all", "c", "a", "b"]);
  });
});
