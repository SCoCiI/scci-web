import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, signedInUser, testApp } from "./helpers.js";

// docs/prd/0005-upcoming-events.md, docs/spec/0004-upcoming-events.md §4–§7

let t: Awaited<ReturnType<typeof testApp>>;
let volunteer: Awaited<ReturnType<typeof signedInUser>>;
let otherVolunteer: Awaited<ReturnType<typeof signedInUser>>;
let admin: Awaited<ReturnType<typeof signedInUser>>;

beforeAll(async () => {
  t = await testApp();
  volunteer = await signedInUser(t, "volunteer");
  otherVolunteer = await signedInUser(t, "volunteer");
  admin = await signedInUser(t, "admin");
});
afterAll(async () => {
  await t.app.close();
});

let n = 0;
/** Unique per run and call: the database keeps events from earlier runs. */
const uniq = () => `${Date.now().toString(36)}${(n++).toString(36)}`;
const DAY = 24 * 3600 * 1000;
const tr = (title: string) => ({ title, place: "GPO", summary: "A short summary", body: "" });

/** A complete event body, starting `days` from now. */
function eventInput(days = 30, title = `Vigil ${uniq()}`) {
  return {
    startsAt: new Date(Date.now() + days * DAY).toISOString(),
    city: "dublin",
    translations: { en: tr(title), "zh-Hans": tr("悼念集会") },
  };
}

type Actor = typeof volunteer;
async function create(actor: Actor, input: object = eventInput()) {
  const res = await actor.call("POST", "/api/admin/events", input);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: string; slug: string; version: number; status: string };
}
const act = async (actor: Actor, id: string, action: string) => {
  const current = (await admin.call("GET", `/api/admin/events/${id}`)).json() as { version: number };
  return actor.call("POST", `/api/admin/events/${id}/${action}`, { version: current.version });
};
async function published(input: object = eventInput()) {
  const e = await create(admin, input);
  const res = await act(admin, e.id, "publish");
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { id: string; slug: string; version: number };
}

describe("creating drafts", () => {
  it("generates the path from the start date (Irish time) and the English title", async () => {
    const id = uniq();
    const e = await create(volunteer, {
      ...eventInput(),
      startsAt: "2031-07-15T23:30:00Z", // already 16 July in Ireland
      translations: { en: tr(`Vigil for Jacky at the GPO ${id}`), "zh-Hans": tr("悼念") },
    });
    expect(e.status).toBe("draft");
    expect(e.slug).toBe(`2031-07-16-vigil-for-jacky-at-the-gpo-${id}`);
  });

  it("uses a placeholder while the English title is empty, and lets the author choose a path", async () => {
    const draft = await create(volunteer, {
      startsAt: "2031-08-01T10:00:00Z",
      translations: { en: tr(""), "zh-Hans": tr("") },
    });
    expect(draft.slug).toMatch(/^2031-08-01-event-[0-9a-f]{6}$/);
    const id = uniq();
    const chosen = await create(volunteer, {
      ...eventInput(),
      startsAt: "2031-08-02T10:00:00Z",
      slug: `my-own-path-${id}`,
    });
    expect(chosen.slug).toBe(`2031-08-02-my-own-path-${id}`);
  });

  it("adds a number when a generated path is already taken", async () => {
    const input = { ...eventInput(30, `Same title ${uniq()}`), startsAt: "2031-10-01T10:00:00Z" };
    const first = await create(volunteer, input);
    const second = await create(volunteer, input);
    expect(second.slug).toBe(`${first.slug}-2`);
  });

  it("rejects duplicate, reserved and malformed paths", async () => {
    const input = {
      ...eventInput(),
      startsAt: "2031-09-01T10:00:00Z",
      slug: `dup-${Date.now().toString(36)}`,
    };
    await create(volunteer, input);
    expect((await volunteer.call("POST", "/api/admin/events", input)).statusCode).toBe(409);
    const reserved = await volunteer.call("POST", "/api/admin/events", {
      ...eventInput(),
      startsAt: "2026-12-12T14:00:00Z",
      slug: "dublin-vigil",
    });
    expect(reserved.json().error.code).toBe("SLUG_TAKEN");
    const bad = await volunteer.call("POST", "/api/admin/events", { ...eventInput(), slug: "Not A Path" });
    expect(bad.json().error.code).toBe("INVALID_SLUG");
  });

  it("requires English and Simplified Chinese versions, and https links", async () => {
    const noZh = await volunteer.call("POST", "/api/admin/events", {
      ...eventInput(),
      translations: { en: tr("x") },
    });
    expect(noZh.statusCode).toBe(400);
    const http = await volunteer.call("POST", "/api/admin/events", {
      ...eventInput(),
      mapUrl: "http://maps.example",
    });
    expect(http.statusCode).toBe(400);
  });

  it("accepts the Markdown subset and refuses anything else", async () => {
    const ok =
      "## Plan\n\n**Bring** a *candle*.\n\n- one\n- two\n\n1. first\n\n> quote\n\n[Map](https://maps.example) <a@b.ie>";
    await create(volunteer, {
      ...eventInput(),
      translations: { en: { ...tr(`Body ${uniq()}`), body: ok }, "zh-Hans": tr("正文") },
    });
    for (const body of [
      "<script>x</script>",
      "![img](https://x.ie/a.png)",
      "# Big",
      "[x](javascript:alert(1))",
      "```\ncode\n```",
      "---",
    ]) {
      const res = await volunteer.call("POST", "/api/admin/events", {
        ...eventInput(),
        translations: { en: { ...tr(`Body ${uniq()}`), body }, "zh-Hans": tr("正文") },
      });
      expect(res.json().error?.code, body).toBe("INVALID_BODY");
    }
  });

  it("counts length in characters, not bytes", async () => {
    const res = await volunteer.call("POST", "/api/admin/events", {
      ...eventInput(),
      translations: { en: tr(`x ${uniq()}`), "zh-Hans": tr("悼".repeat(80)) },
    });
    expect(res.statusCode).toBe(201);
    const tooLong = await volunteer.call("POST", "/api/admin/events", {
      ...eventInput(),
      translations: { en: tr(`x ${uniq()}`), "zh-Hans": tr("悼".repeat(81)) },
    });
    expect(tooLong.statusCode).toBe(400);
  });
});

describe("review and publication (PRD-0005 §2, §4)", () => {
  it("volunteers submit; only admins publish", async () => {
    const e = await create(volunteer);
    expect((await act(volunteer, e.id, "publish")).statusCode).toBe(403);
    expect((await act(volunteer, e.id, "submit")).json().status).toBe("pending");
    // Pending events can no longer be edited by volunteers.
    const save = await volunteer.call("PUT", `/api/admin/events/${e.id}`, { ...eventInput(), version: 2 });
    expect(save.statusCode).toBe(403);
    expect((await act(admin, e.id, "publish")).json().status).toBe("published");
  });

  it("an incomplete event cannot be submitted, and the missing fields are listed", async () => {
    const e = await create(volunteer, {
      startsAt: eventInput().startsAt,
      translations: { en: tr(`Only English ${uniq()}`), "zh-Hans": tr("") },
    });
    const res = await act(volunteer, e.id, "submit");
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields).toEqual(["city", "title.zh-Hans"]);
  });

  it("the author or an admin can withdraw a submission; an admin can send it back", async () => {
    const mine = await create(volunteer);
    await act(volunteer, mine.id, "submit");
    expect((await act(otherVolunteer, mine.id, "withdraw")).statusCode).toBe(403);
    expect((await act(volunteer, mine.id, "withdraw")).json().status).toBe("draft");
    await act(volunteer, mine.id, "submit");
    expect((await act(admin, mine.id, "reject")).json().status).toBe("draft");
    expect((await act(volunteer, mine.id, "reject")).statusCode).toBe(403);
  });

  it("published events: only admins edit, unpublish and republish; the path is locked", async () => {
    const e = await published();
    const before = t.revalidations.length;
    const edit = { ...eventInput(), slug: "changed-path", version: e.version };
    expect((await volunteer.call("PUT", `/api/admin/events/${e.id}`, edit)).statusCode).toBe(403);
    const saved = await admin.call("PUT", `/api/admin/events/${e.id}`, edit);
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json().slug).toBe(e.slug);
    expect((await act(volunteer, e.id, "unpublish")).statusCode).toBe(403);
    expect((await act(admin, e.id, "unpublish")).json().status).toBe("unpublished");
    expect((await act(admin, e.id, "republish")).json().status).toBe("published");
    expect(t.revalidations.length - before).toBe(3);
  });

  it("published events must stay complete", async () => {
    const e = await published();
    const res = await admin.call("PUT", `/api/admin/events/${e.id}`, {
      ...eventInput(),
      translations: { en: tr(""), "zh-Hans": tr("x") },
      version: e.version,
    });
    expect(res.json().error.code).toBe("INCOMPLETE");
  });

  it("rejects transitions from the wrong state", async () => {
    const e = await create(volunteer);
    expect((await act(admin, e.id, "unpublish")).statusCode).toBe(409);
    expect((await act(admin, e.id, "republish")).statusCode).toBe(409);
  });

  it("only drafts that were never published can be deleted", async () => {
    const draft = await create(volunteer);
    expect((await volunteer.call("DELETE", `/api/admin/events/${draft.id}`)).statusCode).toBe(200);
    const live = await published();
    expect((await admin.call("DELETE", `/api/admin/events/${live.id}`)).statusCode).toBe(409);
  });
});

describe("concurrent edits (SPEC-0004 §6.3)", () => {
  it("the second save with a stale version is refused", async () => {
    const e = await create(volunteer);
    const first = await volunteer.call("PUT", `/api/admin/events/${e.id}`, {
      ...eventInput(),
      slug: e.slug,
      version: e.version,
    });
    expect(first.statusCode).toBe(200);
    const second = await otherVolunteer.call("PUT", `/api/admin/events/${e.id}`, {
      ...eventInput(),
      slug: e.slug,
      version: e.version,
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("EVENT_CONFLICT");
  });
});

describe("audit log (SPEC-0004 §6.2)", () => {
  it("records actions with field names only", async () => {
    const e = await create(volunteer);
    await volunteer.call("PUT", `/api/admin/events/${e.id}`, {
      ...eventInput(),
      slug: e.slug,
      startsAt: new Date(Date.now() + 40 * DAY).toISOString(),
      translations: { en: tr("New title"), "zh-Hans": tr("悼念集会"), ja: tr("追悼") },
      version: e.version,
    });
    await act(volunteer, e.id, "submit");
    const logs = await db.auditLog.findMany({ where: { targetId: e.id }, orderBy: { id: "asc" } });
    expect(logs.map((l) => l.action)).toEqual(["event.created", "event.updated", "event.submitted"]);
    const fields = logs[1]!.changedFields as string[];
    expect(fields).toEqual(expect.arrayContaining(["startsAt", "title.en", "translations.ja"]));
    expect(JSON.stringify(logs)).not.toContain("New title");
  });

  it("does not log a save that changed nothing", async () => {
    const e = await create(volunteer, eventInput(30, `Unchanged ${uniq()}`));
    const detail = (await volunteer.call("GET", `/api/admin/events/${e.id}`)).json();
    await volunteer.call("PUT", `/api/admin/events/${e.id}`, {
      startsAt: detail.startsAt,
      city: detail.city,
      slug: detail.slug,
      translations: detail.translations,
      version: detail.version,
    });
    expect(await db.auditLog.count({ where: { targetId: e.id, action: "event.updated" } })).toBe(0);
  });
});

describe("public API (SPEC-0004 §7.2)", () => {
  it("lists only published events, without internal fields", async () => {
    const draft = await create(volunteer);
    const live = await published();
    const res = await t.app.inject({ method: "GET", url: "/api/public/events/upcoming" });
    const slugs = (res.json().items as { slug: string }[]).map((e) => e.slug);
    expect(slugs).toContain(live.slug);
    expect(slugs).not.toContain(draft.slug);
    expect(res.body).not.toMatch(/createdById|updatedById|version/);
    expect((await t.app.inject({ method: "GET", url: `/api/public/events/${draft.slug}` })).statusCode).toBe(
      404,
    );
  });

  it("an event that has ended moves to the past list; admins can hide it there", async () => {
    const old = await published({ ...eventInput(-3), endsAt: new Date(Date.now() - 2 * DAY).toISOString() });
    const past = async () =>
      (
        (await t.app.inject({ method: "GET", url: "/api/public/events/past" })).json().items as {
          slug: string;
        }[]
      ).map((e) => e.slug);
    const upcoming = (
      (await t.app.inject({ method: "GET", url: "/api/public/events/upcoming" })).json().items as {
        slug: string;
      }[]
    ).map((e) => e.slug);
    expect(upcoming).not.toContain(old.slug);
    expect(await past()).toContain(old.slug);

    const current = (await admin.call("GET", `/api/admin/events/${old.id}`)).json();
    expect(current.ended).toBe(true);
    expect(
      (
        await volunteer.call("PATCH", `/api/admin/events/${old.id}/visibility`, {
          showInPast: false,
          version: current.version,
        })
      ).statusCode,
    ).toBe(403);
    const hidden = await admin.call("PATCH", `/api/admin/events/${old.id}/visibility`, {
      showInPast: false,
      version: current.version,
    });
    expect(hidden.json().showInPast).toBe(false);
    expect(await past()).not.toContain(old.slug);
  });

  it("only ended events can be hidden from the past list", async () => {
    const live = await published();
    const res = await admin.call("PATCH", `/api/admin/events/${live.id}/visibility`, {
      showInPast: false,
      version: live.version,
    });
    expect(res.statusCode).toBe(409);
  });
});

describe("back-office list", () => {
  it("volunteers see the tabs; the pending count is for admins", async () => {
    const e = await create(volunteer);
    await act(volunteer, e.id, "submit");
    // Earlier runs may have left many events, so look through every page.
    const ids: string[] = [];
    for (let page = 1; ; page++) {
      const res = (
        await volunteer.call("GET", `/api/admin/events?tab=pending&pageSize=100&page=${page}`)
      ).json();
      ids.push(...res.items.map((x: { id: string }) => x.id));
      if (page * res.pageSize >= res.total) break;
    }
    expect(ids).toContain(e.id);
    expect((await volunteer.call("GET", "/api/admin/events/pending-count")).statusCode).toBe(403);
    expect((await admin.call("GET", "/api/admin/events/pending-count")).json().count).toBeGreaterThan(0);
  });
});

describe("export for a custom page (SPEC-0004 §12)", () => {
  it("downloads a published event's public fields and every language, for Admins only", async () => {
    const e = await published();
    const url = `/api/admin/events/${e.id}/export`;
    expect((await volunteer.call("GET", url)).statusCode).toBe(403);

    const res = await admin.call("GET", url);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers["content-disposition"]).toBe(`attachment; filename="${e.slug}.json"`);
    const out = res.json();
    expect(out.format).toBe("scci-event/1");
    expect(out.slug).toBe(e.slug);
    expect(out.city).toBe("dublin");
    expect(out.poster).toBeNull();
    expect(Object.keys(out.translations)).toEqual(["en", "zh-Hans"]);
    expect(out.translations["zh-Hans"]).toMatchObject({ title: "悼念集会", place: "GPO" });
    // Nothing internal: no ids, accounts, status or version.
    expect(res.body).not.toContain(e.id);
    expect(out).not.toHaveProperty("status");
    const log = await db.auditLog.findFirst({ where: { action: "event.exported" }, orderBy: { id: "desc" } });
    expect(log?.targetId).toBe(e.id);
  });

  it("refuses drafts", async () => {
    const draft = await create(volunteer);
    expect((await admin.call("GET", `/api/admin/events/${draft.id}/export`)).statusCode).toBe(409);
  });
});
