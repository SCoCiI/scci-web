import { describe, expect, it } from "vitest";
import { currentIrishYear, recordsStatsQuerySchema } from "./records-stats";

const parse = (q: object) => recordsStatsQuerySchema.safeParse(q);

describe("records stats query", () => {
  it("defaults to this year by county", () => {
    expect(parse({}).data).toEqual({ year: currentIrishYear(), by: "county" });
  });
  it("accepts all, a past year and constituencies", () => {
    expect(parse({ year: "all", by: "constituency" }).data).toEqual({ year: "all", by: "constituency" });
    expect(parse({ year: "2021" }).data?.year).toBe(2021);
  });
  it("rejects years out of range and unknown groupings", () => {
    expect(parse({ year: "2019" }).success).toBe(false);
    expect(parse({ year: String(currentIrishYear() + 1) }).success).toBe(false);
    expect(parse({ year: "26" }).success).toBe(false);
    expect(parse({ by: "town" }).success).toBe(false);
  });
  it("takes the year in Irish time", () => {
    expect(currentIrishYear(new Date("2026-12-31T23:30:00Z"))).toBe(2026);
    expect(currentIrishYear(new Date("2027-01-01T00:30:00Z"))).toBe(2027);
  });
});
