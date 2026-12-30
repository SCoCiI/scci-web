import { currentIrishYear } from "@scci/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, signedInUser, testApp } from "./helpers.js";

// PRD-0010 §3–§4, SPEC-0008 §5

type Category = { id: string; kind: string; nameEn: string };
type Stats = {
  year: number | "all";
  by: string;
  total: number;
  counts: Record<string, number>;
  years: number[];
};

let t: Awaited<ReturnType<typeof testApp>>;
let volunteer: Awaited<ReturnType<typeof signedInUser>>;
let categories: Category[];
const created: string[] = [];
const pick = (kind: string, nameEn: string) =>
  categories.find((c) => c.kind === kind && c.nameEn === nameEn)!.id;

const setFlag = (state: "off" | "limited" | "on") =>
  db.featureFlag.upsert({
    where: { key: "dataRecords" },
    create: { key: "dataRecords", state },
    update: { state },
  });

let ip = 0;
const stats = async (query = "") => {
  const res = await t.app.inject({
    method: "GET",
    url: `/api/public/records/stats${query}`,
    remoteAddress: `10.9.${ip % 250}.${ip++ % 7}`,
  });
  return { res, body: res.json() as Stats };
};

const create = async (occurredOn: string, county: string, constituency: string) => {
  const res = await volunteer.call("POST", "/api/admin/incidents", {
    occurredOn,
    timeOfDay: "unknown",
    county,
    constituency,
    placeTypeId: pick("place_type", "Street"),
    sourceId: pick("source", "Witness"),
    typeIds: [pick("incident_type", "Verbal abuse or harassment")],
    racistConduct: "yes",
    injury: "none",
    reportedToGarda: "unknown",
    perpetratorCount: "one",
    perpetratorAge: "unknown",
    victims: [{ ageBand: "unknown", gender: "unknown" }],
    sourceLinks: [],
    narrative: "A private narrative that must never reach the public statistics.",
  });
  expect(res.statusCode).toBe(201);
  created.push(res.json().id);
};

beforeAll(async () => {
  t = await testApp();
  volunteer = await signedInUser(t, "volunteer");
  const admin = await signedInUser(t, "admin");
  categories = (await admin.call("GET", "/api/admin/incident-categories")).json().items;
});
beforeEach(() => setFlag("on"));
afterAll(async () => {
  await db.incident.deleteMany({ where: { id: { in: created } } });
  await setFlag("off");
  await t.app.close();
});

describe("records stats", () => {
  it("is not found while the flag is off", async () => {
    await setFlag("off");
    expect((await stats()).res.statusCode).toBe(404);
    await setFlag("limited");
    expect((await stats()).res.statusCode).toBe(404);
  });

  it("counts records per county and constituency for one year", async () => {
    // Other test files and local data may hold records too, so compare against a baseline.
    const before = (await stats("?year=2021")).body;
    const beforeC = (await stats("?year=2021&by=constituency")).body;
    const beforeAll = (await stats("?year=all")).body;
    await create("2021-03-01", "carlow", "carlow-kilkenny");
    await create("2021-12-31", "carlow", "carlow-kilkenny");
    await create("2021-06-15", "kilkenny", "carlow-kilkenny");
    await create("2022-01-01", "carlow", "carlow-kilkenny");

    const { res, body } = await stats("?year=2021");
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(body.year).toBe(2021);
    expect(body.by).toBe("county");
    expect(body.total).toBe(before.total + 3);
    expect(body.counts.carlow).toBe((before.counts.carlow ?? 0) + 2);
    expect(body.counts.kilkenny).toBe((before.counts.kilkenny ?? 0) + 1);
    expect(body.years).toEqual(expect.arrayContaining([2021, 2022, currentIrishYear()]));
    expect(body.years).toEqual([...body.years].sort((a, b) => a - b));

    const byC = (await stats("?year=2021&by=constituency")).body;
    expect(byC.counts["carlow-kilkenny"]).toBe((beforeC.counts["carlow-kilkenny"] ?? 0) + 3);

    const all = (await stats("?year=all")).body;
    expect(all.year).toBe("all");
    expect(all.total).toBe(beforeAll.total + 4);
  });

  it("defaults to this year by county, and leaves out areas without records", async () => {
    const { body } = await stats();
    expect(body.year).toBe(currentIrishYear());
    expect(body.by).toBe("county");
    expect(Object.values(body.counts).every((n) => n > 0)).toBe(true);
  });

  it("returns only numbers", async () => {
    const { res, body } = await stats("?year=2021");
    expect(Object.keys(body).sort()).toEqual(["by", "counts", "total", "year", "years"]);
    expect(res.body).not.toContain("narrative");
    expect(res.body).not.toContain("private");
  });

  it("rejects bad queries", async () => {
    for (const q of ["?year=2019", `?year=${currentIrishYear() + 1}`, "?year=abc", "?by=town"]) {
      expect((await stats(q)).res.statusCode).toBe(400);
    }
  });
});
