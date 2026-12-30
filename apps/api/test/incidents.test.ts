import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { csvCell } from "../src/incidents/csv.js";
import { db, signedInUser, testApp } from "./helpers.js";

// PRD-0009, SPEC-0007 §7–§8

type Category = {
  id: string;
  kind: string;
  nameEn: string;
  nameZhHans: string;
  active: boolean;
  isOther: boolean;
  usage?: number;
};

let t: Awaited<ReturnType<typeof testApp>>;
let volunteer: Awaited<ReturnType<typeof signedInUser>>;
let admin: Awaited<ReturnType<typeof signedInUser>>;
let categories: Category[];
const pick = (kind: string, nameEn: string) =>
  categories.find((c) => c.kind === kind && c.nameEn === nameEn)!;

beforeAll(async () => {
  t = await testApp();
  volunteer = await signedInUser(t, "volunteer");
  admin = await signedInUser(t, "admin");
  categories = (await admin.call("GET", "/api/admin/incident-categories")).json().items;
});
afterAll(() => t.app.close());

let n = 0;
const unique = () => `${Date.now().toString(36)}-${n++}`;
const record = (over: object = {}) => ({
  occurredOn: "2026-12-01",
  timeOfDay: "evening",
  county: "dublin",
  constituency: "dublin-central",
  area: "Dublin 1",
  placeTypeId: pick("place_type", "Street").id,
  sourceId: pick("source", "Witness").id,
  typeIds: [pick("incident_type", "Verbal abuse or harassment").id],
  racistConduct: "yes",
  injury: "none",
  reportedToGarda: "no",
  perpetratorCount: "two_three",
  perpetratorAge: "minor",
  victims: [
    { ageBand: "26_35", gender: "female" },
    { ageBand: "unknown", gender: "male" },
  ],
  sourceLinks: ["https://news.example/story"],
  narrative: `Two teenagers shouted at a couple near the station. ${unique()}`,
  ...over,
});
const create = async (over: object = {}) => {
  const res = await volunteer.call("POST", "/api/admin/incidents", record(over));
  expect(res.statusCode).toBe(201);
  return res.json();
};

describe("incident records", () => {
  it("volunteers record and edit; only admins delete and export", async () => {
    const i = await create();
    expect(i.victims).toEqual(record().victims);
    expect(i.createdBy.name).toBeTruthy();
    expect((await volunteer.call("DELETE", `/api/admin/incidents/${i.id}`)).statusCode).toBe(403);
    expect((await volunteer.call("GET", "/api/admin/incidents/export")).statusCode).toBe(403);
    expect((await volunteer.call("POST", "/api/admin/incident-categories", {})).statusCode).toBe(403);
    // A volunteer may edit someone else's record.
    const other = (await admin.call("POST", "/api/admin/incidents", record())).json();
    const edited = await volunteer.call("PUT", `/api/admin/incidents/${other.id}`, {
      ...record(),
      version: other.version,
      injury: "self_treated",
    });
    expect(edited.json().injury).toBe("self_treated");
  });

  it("stores the narrative encrypted", async () => {
    const i = await create({ narrative: "The words used were very specific." });
    const row = await db.incident.findUnique({ where: { id: i.id } });
    expect(row!.narrativeEncrypted.startsWith("v1:")).toBe(true);
    expect(row!.narrativeEncrypted).not.toContain("specific");
    expect((await volunteer.call("GET", `/api/admin/incidents/${i.id}`)).json().narrative).toBe(
      "The words used were very specific.",
    );
  });

  it("checks categories and the county's constituencies", async () => {
    const wrongKind = await volunteer.call(
      "POST",
      "/api/admin/incidents",
      record({ placeTypeId: pick("source", "Witness").id }),
    );
    expect(wrongKind.json().error).toMatchObject({ code: "INVALID_CATEGORY", message: "placeTypeId" });
    const wrongPlace = await volunteer.call(
      "POST",
      "/api/admin/incidents",
      record({ constituency: "cork-east" }),
    );
    expect(wrongPlace.statusCode).toBe(400);
  });

  it("refuses a stale save and records only field names", async () => {
    const i = await create();
    const save = (version: number, over: object) =>
      volunteer.call("PUT", `/api/admin/incidents/${i.id}`, {
        ...record(),
        narrative: i.narrative,
        version,
        ...over,
      });
    const first = await save(i.version, {
      narrative: "Changed text",
      county: "cork",
      constituency: "cork-east",
    });
    expect(first.statusCode).toBe(200);
    expect((await save(i.version, { injury: "self_treated" })).json().error.code).toBe("INCIDENT_CONFLICT");
    const log = await db.auditLog.findFirst({ where: { targetId: i.id, action: "incident.updated" } });
    expect(log!.changedFields).toEqual(["county", "constituency", "narrative"]);
    expect(JSON.stringify(log)).not.toContain("Changed text");
  });

  it("lists with filters and pages; suggests areas", async () => {
    const area = `Area ${unique()}`;
    const a = await create({ county: "galway", constituency: "galway-west", area, occurredOn: "2026-11-02" });
    await create({ county: "galway", constituency: "galway-west", area, occurredOn: "2026-11-01" });
    const list = (q: string) => volunteer.call("GET", `/api/admin/incidents?${q}`).then((r) => r.json());
    const page = await list("county=galway&from=2026-11-01&to=2026-11-30&pageSize=1");
    expect(page.items[0].id).toBe(a.id);
    expect(page.total).toBeGreaterThanOrEqual(2);
    expect(page.items[0]).not.toHaveProperty("narrative");
    const byType = await list(
      `typeId=${pick("incident_type", "Physical assault").id}&county=galway&from=2026-11-01`,
    );
    expect(byType.items.map((x: { id: string }) => x.id)).not.toContain(a.id);
    const areas = (await volunteer.call("GET", "/api/admin/incidents/areas?county=galway")).json().items;
    expect(areas).toContain(area);
  });

  it("deletes a record with its victims and types", async () => {
    const i = await create();
    expect((await admin.call("DELETE", `/api/admin/incidents/${i.id}`)).statusCode).toBe(200);
    expect(await db.incidentVictim.count({ where: { incidentId: i.id } })).toBe(0);
    expect(await db.incidentTypeLink.count({ where: { incidentId: i.id } })).toBe(0);
    expect((await admin.call("GET", `/api/admin/incidents/${i.id}`)).statusCode).toBe(404);
  });

  it("exports CSV in the admin's language, safe to open in Excel", async () => {
    const area = `Export ${unique()}`;
    await create({ county: "kerry", constituency: "kerry", area, narrative: '=HYPERLINK("http://x")' });
    const res = await admin.call("GET", "/api/admin/incidents/export?county=kerry");
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="scci-incidents-/);
    expect(res.body.charCodeAt(0)).toBe(0xfeff);
    expect(res.body).toContain("Kerry");
    expect(res.body).toContain(`"'=HYPERLINK(""http://x"")"`);
    const log = await db.auditLog.findFirst({
      where: { action: "incident.exported" },
      orderBy: { id: "desc" },
    });
    expect(log!.changedFields).toEqual(expect.arrayContaining(["county:kerry"]));
  });

  it("csvCell quotes and neutralises formulas", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("-1+2")).toBe("'-1+2");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell(null)).toBe("");
  });
});

describe("incident categories", () => {
  const names = (base: string) => ({ nameZhHans: `${base}简`, nameZhHant: `${base}繁`, nameEn: base });
  const add = async (kind: string) => {
    const res = await admin.call("POST", "/api/admin/incident-categories", {
      kind,
      ...names(`Cat ${unique()}`),
    });
    expect(res.statusCode).toBe(201);
    return res.json() as Category;
  };

  it("adds, renames and refuses duplicate names", async () => {
    const c = await add("incident_type");
    const dup = await admin.call("POST", "/api/admin/incident-categories", {
      kind: "incident_type",
      ...names(c.nameEn),
    });
    expect(dup.json().error.code).toBe("CATEGORY_NAME_TAKEN");
    const renamed = await admin.call(
      "PUT",
      `/api/admin/incident-categories/${c.id}`,
      names(`Renamed ${unique()}`),
    );
    expect(renamed.json().nameEn).toMatch(/^Renamed/);
    // New options come before "Other".
    const list: Category[] = (await admin.call("GET", "/api/admin/incident-categories")).json().items;
    const types = list.filter((x) => x.kind === "incident_type");
    expect(types.at(-1)!.isOther).toBe(true);
  });

  it("deactivated options are refused for new records but kept on old ones", async () => {
    const c = await add("place_type");
    const i = await create({ placeTypeId: c.id });
    await admin.call("POST", `/api/admin/incident-categories/${c.id}/deactivate`);
    const fresh = await volunteer.call("POST", "/api/admin/incidents", record({ placeTypeId: c.id }));
    expect(fresh.json().error.code).toBe("INVALID_CATEGORY");
    const keep = await volunteer.call("PUT", `/api/admin/incidents/${i.id}`, {
      ...record({ placeTypeId: c.id }),
      version: i.version,
    });
    expect(keep.statusCode).toBe(200);
  });

  it("deletes only unused options; merges move records without duplicates", async () => {
    const a = await add("incident_type");
    const b = await add("incident_type");
    const i = await create({ typeIds: [a.id, b.id] });
    const j = await create({ typeIds: [a.id] });
    expect((await admin.call("DELETE", `/api/admin/incident-categories/${a.id}`)).json().error.code).toBe(
      "CATEGORY_IN_USE",
    );
    const merged = await admin.call("POST", `/api/admin/incident-categories/${a.id}/merge`, { intoId: b.id });
    expect(merged.json().rows).toBe(2);
    expect((await volunteer.call("GET", `/api/admin/incidents/${i.id}`)).json().typeIds).toEqual([b.id]);
    expect((await volunteer.call("GET", `/api/admin/incidents/${j.id}`)).json().typeIds).toEqual([b.id]);
    const unused = await add("source");
    expect((await admin.call("DELETE", `/api/admin/incident-categories/${unused.id}`)).statusCode).toBe(200);
  });

  it("protects Other and reorders the rest", async () => {
    const other = pick("source", "Other");
    for (const action of ["deactivate", "merge"]) {
      const res = await admin.call("POST", `/api/admin/incident-categories/${other.id}/${action}`, {
        intoId: pick("source", "Witness").id,
      });
      expect(res.json().error.code).toBe("CATEGORY_PROTECTED");
    }
    expect((await admin.call("DELETE", `/api/admin/incident-categories/${other.id}`)).json().error.code).toBe(
      "CATEGORY_PROTECTED",
    );
    const list: Category[] = (await admin.call("GET", "/api/admin/incident-categories")).json().items;
    const ids = list.filter((c) => c.kind === "source" && !c.isOther).map((c) => c.id);
    const reversed = [...ids].reverse();
    expect(
      (await admin.call("PUT", "/api/admin/incident-categories/order", { kind: "source", ids: reversed }))
        .statusCode,
    ).toBe(200);
    const after: Category[] = (await admin.call("GET", "/api/admin/incident-categories")).json().items;
    expect(after.filter((c) => c.kind === "source" && !c.isOther).map((c) => c.id)).toEqual(reversed);
    // Put them back for other tests.
    await admin.call("PUT", "/api/admin/incident-categories/order", { kind: "source", ids });
  });

  it("shows usage counts to admins only", async () => {
    const v: Category[] = (await volunteer.call("GET", "/api/admin/incident-categories")).json().items;
    expect(v[0]).not.toHaveProperty("usage");
    const a: Category[] = (await admin.call("GET", "/api/admin/incident-categories")).json().items;
    expect(typeof a[0]!.usage).toBe("number");
  });
});
