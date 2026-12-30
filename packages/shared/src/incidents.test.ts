import { describe, expect, it } from "vitest";
import { incidentInputSchema, irishToday } from "./incidents";

// SPEC-0007 §6

const ID = "01a2c47c-8b82-7371-986c-ddaaa4364ed8";
const valid = {
  occurredOn: "2026-12-01",
  county: "dublin",
  constituency: "dublin-central",
  placeTypeId: ID,
  sourceId: ID,
  typeIds: [ID],
  racistConduct: "yes",
  injury: "none",
  reportedToGarda: "unknown",
  perpetratorCount: "one",
  perpetratorAge: "adult",
  victims: [{ ageBand: "26_35", gender: "female" }],
  narrative: "  A man shouted abuse at the victim.  ",
};
const issues = (input: object) =>
  incidentInputSchema.safeParse(input).error?.issues.map((i) => i.path.join(".")) ?? [];

describe("incidentInputSchema", () => {
  it("accepts a complete record, trimming text and filling defaults", () => {
    const r = incidentInputSchema.parse({ ...valid, area: "  " });
    expect(r.narrative).toBe("A man shouted abuse at the victim.");
    expect(r.area).toBeNull();
    expect(r.timeOfDay).toBe("unknown");
    expect(r.sourceLinks).toEqual([]);
  });

  it("requires the constituency to be in the county", () => {
    expect(issues({ ...valid, constituency: "cork-east" })).toEqual(["constituency"]);
    expect(issues({ ...valid, county: "meath", constituency: "louth" })).toEqual([]);
  });

  it("refuses dates after today in Ireland", () => {
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    expect(issues({ ...valid, occurredOn: tomorrow })).toEqual(["occurredOn"]);
    expect(issues({ ...valid, occurredOn: irishToday() })).toEqual([]);
  });

  it("limits victims, types and links", () => {
    expect(issues({ ...valid, victims: [] })).toEqual(["victims"]);
    expect(issues({ ...valid, victims: Array(21).fill(valid.victims[0]) })).toEqual(["victims"]);
    expect(issues({ ...valid, typeIds: [] })).toEqual(["typeIds"]);
    expect(issues({ ...valid, typeIds: [ID, ID] })).toEqual(["typeIds"]);
    expect(issues({ ...valid, sourceLinks: ["javascript:alert(1)"] })).toEqual(["sourceLinks.0"]);
    expect(issues({ ...valid, narrative: "x".repeat(2001) })).toEqual(["narrative"]);
    expect(issues({ ...valid, narrative: "   " })).toEqual(["narrative"]);
  });
});
