import { readFileSync } from "node:fs";
import { CSO_VIEW_TABLES, CSO_VIEWS, GARDA_DIVISION_KEYS, type CsoView } from "@scci/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CsoFetchError, type FetchTable } from "../src/cso/client.js";
import { CsoParseError, Cube } from "../src/cso/jsonstat.js";
import { refreshDue, refreshView, type RefreshDeps } from "../src/cso/refresh.js";
import { buildView } from "../src/cso/views.js";
import { db, signedInUser, testApp } from "./helpers.js";

// SPEC-0009 §5–§6. Fixtures are trimmed copies of the real tables (scripts/trim-cso-fixture.mjs).

const raw = (table: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/cso/${table}.json`, import.meta.url), "utf8"));
const cubes = (view: CsoView) =>
  Object.fromEntries(CSO_VIEW_TABLES[view].map((t) => [t, new Cube(t, raw(t))]));
const ASIAN = "Asian Irish/Asian Indian/Chinese/other Asian background";

describe("JSON-stat by label", () => {
  it("finds values by labels, whatever the order of categories", () => {
    // EQA04 lists "All ethnicities" first, EQA95 last.
    const eqa04 = new Cube("EQA04", raw("EQA04"));
    expect(
      eqa04.get([
        [/^experienced/i, "Yes"],
        ["Ethnicity", ASIAN],
      ]),
    ).toBe(34);
    expect(
      eqa04.get([
        [/^experienced/i, "Yes"],
        ["Ethnicity", "All ethnicities"],
      ]),
    ).toBe(22);
    const eqa95 = new Cube("EQA95", raw("EQA95"));
    expect(eqa95.labels("Ethnicity").at(-1)).toBe("All ethnicities");
    expect(
      eqa95.get([
        [/^experienced/i, "Yes"],
        ["Ethnicity", "All ethnicities"],
      ]),
    ).toBe(3);
  });

  it("names what is missing", () => {
    const cube = new Cube("EQA04", raw("EQA04"));
    expect(() =>
      cube.get([
        [/^experienced/i, "Yes"],
        ["Ethnicity", "Martian"],
      ]),
    ).toThrow(/no category "Martian"/);
    expect(() => cube.get([["Ethnicity", ASIAN]])).toThrow(/not chosen/);
    expect(() => new Cube("X", { hello: 1 })).toThrow(CsoParseError);
  });
});

describe("sections (SPEC-0009 §5.4)", () => {
  it("discrimination: overall, each setting's total and actions, Asian against everyone", () => {
    const d = buildView("discrimination", cubes("discrimination"));
    expect(d.years).toEqual([2024]);
    const y = d.byYear["2024"]!;
    expect(y.overall).toMatchObject({ asian: 34, all: 22, black: 49 });
    expect(y.settings.garda).toEqual({ asian: 2, all: 3 });
    // Social settings are split further; the "All experiences" total is used.
    expect(y.settings.social).toEqual({ asian: 3, all: 1 });
    expect(y.actions.none).toEqual({ asian: 71, all: 73 });
  });

  it("crime trend: national quarters summed per year, the current year marked incomplete", () => {
    const t = buildView("crime-trend", cubes("crime-trend"));
    const all = t.series.all;
    expect(all.find((p) => p.year === 2025)).toEqual({ year: 2025, quarters: 4, value: 25357 });
    expect(all.at(-1)).toMatchObject({ year: 2026, quarters: 3 });
    expect(Object.keys(t.series).sort()).toEqual(
      ["all", "assault-harm", "assault-other", "harassment", "threats"].sort(),
    );
  });

  it("crime by division: 21 divisions; their sum is below the national figure", () => {
    const d = buildView("crime-divisions", cubes("crime-divisions"));
    const y2025 = d.years.find((y) => y.year === 2025)!;
    expect(y2025.quarters).toBe(4);
    expect(Object.keys(y2025.values.all).sort()).toEqual([...GARDA_DIVISION_KEYS].sort());
    const sum = Object.values(y2025.values.all).reduce((a, b) => a + b, 0);
    expect(sum).toBe(24508);
    expect(d.years.at(-1)?.quarters).toBe(3);
  });

  it("refuses a division it does not know", () => {
    const changed = structuredClone(raw("CJQ10")) as {
      dimension: Record<string, { label: string; category: { label: Record<string, string> } }>;
    };
    const dim = Object.values(changed.dimension).find((d) => d.label === "Garda Division")!;
    const first = Object.keys(dim.category.label)[0]!;
    dim.category.label[first] = "Atlantis Garda Division";
    expect(() => buildView("crime-divisions", { CJQ10: new Cube("CJQ10", changed) })).toThrow(
      /divisions changed: Atlantis/,
    );
  });

  it("Asian population: local authorities merged into counties", () => {
    const p = buildView("asian-population", cubes("asian-population"));
    expect(p.year).toBe(2022);
    expect(p.asianTotal).toBe(166206);
    expect(p.chinese).toBe(26828);
    expect(Object.keys(p.counties)).toHaveLength(26);
    // Dublin City alone has 29,679; the county adds Dún Laoghaire-Rathdown, Fingal and South Dublin.
    expect(p.counties.dublin.asian).toBeGreaterThan(29679);
    const sum = Object.values(p.counties).reduce((a, c) => a + c.asian, 0);
    expect(sum).toBe(p.asianTotal);
  });
});

describe("refresh and the public endpoint", () => {
  let t: Awaited<ReturnType<typeof testApp>>;
  let mails: { to: string; subject: string }[] = [];
  const log = { info() {}, warn() {}, error() {} } as unknown as RefreshDeps["log"];
  const fixtures: FetchTable = async (table) => raw(table);
  const deps = (fetchTable: FetchTable, now = new Date()): RefreshDeps => ({
    db,
    fetchTable,
    log,
    now: () => now,
    pause: async () => {},
    mailer: async (m) => void mails.push(m),
  });

  beforeAll(async () => {
    t = await testApp();
    await signedInUser(t, "super_admin");
  });
  afterAll(() => t.app.close());
  beforeEach(async () => {
    mails = [];
    await db.csoView.deleteMany();
  });

  const get = (view: string) => t.app.inject({ method: "GET", url: `/api/public/cso/${view}` });

  it("stores every section, serves it with an hour of caching, and 404s before and for unknown views", async () => {
    expect((await get("discrimination")).json()).toMatchObject({ error: { code: "NOT_READY" } });
    expect((await get("nope")).statusCode).toBe(404);

    await refreshDue(deps(fixtures));
    for (const view of CSO_VIEWS) {
      const res = await get(view);
      expect(res.statusCode, view).toBe(200);
      expect(res.headers["cache-control"]).toBe("public, max-age=3600");
      expect(res.json()).toMatchObject({ view, tables: CSO_VIEW_TABLES[view] });
    }
    const body = (await get("discrimination")).json();
    expect(body.sourceUpdated).toBe("2025-06-16T11:00:00.000Z");
    expect(body.data.byYear["2024"].overall.asian).toBe(34);
  });

  it("only fetches again after 30 days", async () => {
    const asked: string[] = [];
    const counting: FetchTable = async (table) => (asked.push(table), raw(table));
    const start = new Date("2027-01-01T00:00:00Z");
    await refreshDue(deps(counting, start));
    const first = asked.length;
    await refreshDue(deps(counting, new Date("2027-01-29T00:00:00Z")));
    expect(asked.length).toBe(first);
    await refreshDue(deps(counting, new Date("2027-02-01T00:00:00Z")));
    expect(asked.length).toBe(first * 2);
  });

  it("keeps the stored section when the CSO cannot be reached", async () => {
    await refreshView(deps(fixtures), "crime-trend");
    const down: FetchTable = async (table) => {
      throw new CsoFetchError(table, "http_503");
    };
    expect(await refreshView(deps(down), "crime-trend")).toBe("fetch_failed");
    const row = await db.csoView.findUniqueOrThrow({ where: { key: "crime-trend" } });
    expect(row.error).toBe("http_503");
    expect(row.data).not.toBeNull();
    expect((await get("crime-trend")).statusCode).toBe(200);
    expect(mails).toHaveLength(0);
  });

  it("a changed table is a parse failure: Super Admins are told once a week", async () => {
    const changed: FetchTable = async (table) => (table === "CJQ01" ? { not: "json-stat" } : raw(table));
    const now = new Date("2027-03-01T00:00:00Z");
    expect(await refreshView(deps(changed, now), "crime-trend")).toBe("parse_failed");
    const row = await db.csoView.findUniqueOrThrow({ where: { key: "crime-trend" } });
    expect(row.data).toBeNull();
    expect(row.error).toMatch(/^parse:CJQ01/);
    const admins = await db.user.count({
      where: { role: "super_admin", status: "active", banned: false, anonymizedAt: null },
    });
    expect(mails).toHaveLength(admins);
    expect(mails[0]?.subject).toMatch(/CSO/);

    await refreshView(deps(changed, new Date("2027-03-05T00:00:00Z")), "crime-trend");
    expect(mails).toHaveLength(admins);
    await refreshView(deps(changed, new Date("2027-03-09T00:00:00Z")), "crime-trend");
    expect(mails).toHaveLength(admins * 2);
  });
});
