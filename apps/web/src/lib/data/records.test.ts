import { describe, expect, it } from "vitest";
import { areaRows, parseView, tableRows, viewQuery } from "./records";

const NOW = new Date("2026-06-01T12:00:00Z");
const params = (q: string) => new URLSearchParams(q);

describe("records view", () => {
  it("reads the year and grouping, falling back to this year by county", () => {
    expect(parseView(params(""), NOW)).toEqual({ year: 2026, by: "county" });
    expect(parseView(params("year=2024&by=constituency"), NOW)).toEqual({ year: 2024, by: "constituency" });
    expect(parseView(params("year=all"), NOW).year).toBe("all");
    for (const bad of ["year=2019", "year=2027", "year=abc", "year=24"]) {
      expect(parseView(params(bad), NOW).year).toBe(2026);
    }
    expect(parseView(params("by=town"), NOW).by).toBe("county");
  });

  it("writes only what differs from the defaults", () => {
    expect(viewQuery({ year: 2026, by: "county" }, NOW)).toBe("tab=records");
    expect(viewQuery({ year: "all", by: "constituency" }, NOW)).toBe("tab=records&year=all&by=constituency");
  });
});

describe("area rows", () => {
  const zh: Record<string, string> = { cork: "科克", dublin: "都柏林", galway: "戈尔韦" };
  const name = (k: string) => zh[k] ?? k;
  const english = (k: string) => k[0]!.toUpperCase() + k.slice(1);

  it("lists every county, with the English name next to a translation", () => {
    const rows = areaRows("county", { dublin: 3 }, name, english);
    expect(rows).toHaveLength(26);
    expect(rows.find((r) => r.key === "dublin")).toEqual({
      key: "dublin",
      name: "都柏林",
      english: "Dublin",
      count: 3,
    });
    expect(rows.find((r) => r.key === "cork")!.count).toBe(0);
  });

  it("lists constituencies by their official names", () => {
    const rows = areaRows("constituency", { "galway-west": 2 }, name, english);
    expect(rows).toHaveLength(43);
    expect(rows.find((r) => r.key === "galway-west")).toEqual({
      key: "galway-west",
      name: "Galway West",
      count: 2,
    });
  });

  it("keeps areas with records, most first, ties and names in alphabetical order", () => {
    const rows = areaRows("county", { galway: 2, cork: 2, dublin: 5 }, name, english);
    expect(tableRows(rows, "count", "zh-Hans").map((r) => r.key)).toEqual(["dublin", "cork", "galway"]);
    expect(tableRows(rows, "name", "zh-Hans").map((r) => r.key)).toEqual(["cork", "dublin", "galway"]);
  });
});
