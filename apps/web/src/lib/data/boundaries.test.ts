import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONSTITUENCIES_2023, COUNTIES, GARDA_DIVISION_KEYS } from "@scci/shared";
import { describe, expect, it } from "vitest";

// The outlines from scripts/gen-boundaries.mjs must use the keys records are stored with (SPEC-0008 §6),
// and those from scripts/gen-garda-divisions.sh the keys of the CSO sections (SPEC-0009 §7).
const keys = (file: string) =>
  (
    JSON.parse(readFileSync(join(__dirname, "../../../public/geo", file), "utf8")) as {
      features: { properties: { key: string } }[];
    }
  ).features
    .map((f) => f.properties.key)
    .sort();

describe("area outlines", () => {
  it("has one outline per county", () => {
    expect(keys("counties-2019.json")).toEqual([...COUNTIES].sort());
  });
  it("has one outline per constituency", () => {
    expect(keys("constituencies-2023.json")).toEqual(CONSTITUENCIES_2023.map((c) => c.key).sort());
  });
  it("has one outline per Garda division of the new operating model", () => {
    expect(keys("garda-divisions.json")).toEqual([...GARDA_DIVISION_KEYS].sort());
  });
});
