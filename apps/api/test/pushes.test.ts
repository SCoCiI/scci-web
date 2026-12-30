import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { claimJob } from "../src/jobs/queue.js";
import type { OutgoingMail } from "../src/mail/mailer.js";
import { sendPush } from "../src/pushes/send.js";
import { deriveKeys, emailLookup, encryptEmail, unsubscribeToken } from "../src/subscribers/crypto.js";
import { newId } from "../src/lib/id.js";
import { config, db, signedInUser } from "./helpers.js";

// PRD-0007 §4, SPEC-0006 §4–§6

const SECRET = "ef".repeat(32);
const keys = deriveKeys(SECRET);
const tests: OutgoingMail[] = [];
let t: Awaited<ReturnType<typeof buildApp>> & { outbox: OutgoingMail[] };
let volunteer: Awaited<ReturnType<typeof signedInUser>>;
let admin: Awaited<ReturnType<typeof signedInUser>>;

beforeAll(async () => {
  const outbox: OutgoingMail[] = [];
  const built = await buildApp({
    config: loadConfig({
      ...process.env,
      ...config,
      SUBSCRIBER_SECRET: SECRET,
      PUBLIC_ORIGIN: "https://site.test",
    } as never),
    db,
    logger: false,
    mailer: async (m) => void outbox.push(m),
    pushMailer: async (m) => void tests.push(m),
    isBreached: async () => false,
    verifyTurnstile: async () => true,
    revalidate: async () => {},
  });
  t = { ...built, outbox };
  volunteer = await signedInUser(t as never, "volunteer");
  admin = await signedInUser(t as never, "admin");
  // Earlier runs may have left subscribers; each test here counts its own.
  await db.subscriber.deleteMany({});
});
afterAll(() => t.app.close());

let n = 0;
async function subscriber(locale: "zh-Hans" | "en", status: "confirmed" | "pending" = "confirmed") {
  const email = `push-${Date.now().toString(36)}-${n++}@example.test`;
  const row = await db.subscriber.create({
    data: {
      id: newId(),
      emailEncrypted: encryptEmail(keys, email),
      emailLookup: emailLookup(keys, email),
      locale,
      status,
      confirmedAt: new Date(),
    },
  });
  return { ...row, email };
}

const complete = {
  translations: {
    "zh-Hans": { subject: "活动通知", body: "## 地点\n\n**GPO** 门前。[详情](https://scci.ie/x)" },
    en: { subject: "Event notice", body: "## Place\n\nOutside the **GPO**." },
  },
};

describe("push emails", () => {
  it("only admins can use them", async () => {
    expect((await volunteer.call("GET", "/api/admin/pushes")).statusCode).toBe(403);
    expect((await volunteer.call("POST", "/api/admin/pushes", complete)).statusCode).toBe(403);
  });

  it("lists newest first, page by page", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await admin.call("POST", "/api/admin/pushes", complete)).json().id);
    const first = (await admin.call("GET", "/api/admin/pushes?pageSize=2")).json();
    expect(first.items.map((r: { id: string }) => r.id)).toEqual([ids[2], ids[1]]);
    expect(first).toMatchObject({ page: 1, pageSize: 2 });
    expect(first.total).toBeGreaterThanOrEqual(3);
    const second = (await admin.call("GET", "/api/admin/pushes?pageSize=2&page=2")).json();
    expect(second.items[0].id).toBe(ids[0]);
  });

  it("refuses formatting outside the subset", async () => {
    const res = await admin.call("POST", "/api/admin/pushes", {
      translations: { ...complete.translations, en: { subject: "x", body: "<script>x</script>" } },
    });
    expect(res.json().error.code).toBe("INVALID_BODY");
  });

  it("drafts are saved with the optimistic lock; only complete ones are sent", async () => {
    const created = await admin.call("POST", "/api/admin/pushes", {
      translations: { "zh-Hans": { subject: "只有中文", body: "正文" }, en: { subject: "", body: "" } },
    });
    expect(created.statusCode).toBe(201);
    const push = created.json();
    expect(push.missing).toEqual(["subject.en", "body.en"]);
    expect(
      (await admin.call("POST", `/api/admin/pushes/${push.id}/send`, { version: push.version })).json().error
        .code,
    ).toBe("INCOMPLETE");
    const saved = await admin.call("PUT", `/api/admin/pushes/${push.id}`, {
      translations: {
        "zh-Hans": { subject: "只有中文", body: "正文" },
        en: { subject: "English", body: "Body" },
      },
      version: push.version,
    });
    expect(saved.json().missing).toEqual([]);
    const stale = await admin.call("PUT", `/api/admin/pushes/${push.id}`, {
      ...complete,
      version: push.version,
    });
    expect(stale.statusCode).toBe(409);
  });

  it("test emails go to the admin, marked as tests, with unsubscribe headers", async () => {
    const push = (
      await admin.call("POST", "/api/admin/pushes", {
        translations: {
          "zh-Hans": { subject: "测试推送", body: "**你好**" },
          en: { subject: "Test push", body: "**Hello**" },
        },
      })
    ).json();
    const res = await admin.call("POST", `/api/admin/pushes/${push.id}/test`, { locale: "en" });
    expect(res.json().to).toBe(admin.email);
    const mail = tests.at(-1)!;
    expect(mail.to).toBe(admin.email);
    expect(mail.subject).toBe("[Test] Test push");
    expect(mail.html).toContain("<strong>Hello</strong>");
    expect(mail.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.text).toContain("https://site.test/en/contact");
  });

  it("sending reaches every confirmed subscriber once, in their language, and skips those who left", async () => {
    const zh = await subscriber("zh-Hans");
    const en = await subscriber("en");
    const leaving = await subscriber("en");
    await subscriber("zh-Hans", "pending");
    const push = (
      await admin.call("POST", "/api/admin/pushes", {
        translations: {
          "zh-Hans": { subject: "中文标题", body: "中文正文" },
          en: { subject: "English subject", body: "English body" },
        },
      })
    ).json();

    const stats = (await admin.call("GET", "/api/admin/pushes/stats")).json();
    expect(stats.byLocale).toEqual({ "zh-Hans": 1, en: 2 });

    const sent = await admin.call("POST", `/api/admin/pushes/${push.id}/send`, { version: push.version });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json().status).toBe("sending");
    expect(sent.json().recipientCount).toBe(3);
    // Sending again is refused.
    expect(
      (await admin.call("POST", `/api/admin/pushes/${push.id}/send`, { version: sent.json().version }))
        .statusCode,
    ).toBe(409);

    // Someone unsubscribes before the worker reaches them.
    await db.subscriber.delete({ where: { id: leaving.id } });

    const job = await claimJob(db);
    expect(job?.type).toBe("push.send");
    const outbox: OutgoingMail[] = [];
    let id = 0;
    const deps = {
      db,
      keys,
      publicOrigin: "https://site.test",
      rate: 1000,
      sleep: async () => {},
      mailer: async (m: OutgoingMail) => {
        outbox.push(m);
        return { messageId: `msg-${push.id}-${id++}` };
      },
    };
    await sendPush(deps, push.id, job!.id);
    expect(outbox.map((m) => [m.to, m.subject]).sort()).toEqual(
      [
        [en.email, "English subject"],
        [zh.email, "中文标题"],
      ].sort(),
    );
    expect(outbox[0]!.headers?.["List-Unsubscribe"]).toMatch(
      /^<https:\/\/site\.test\/api\/public\/subscription\/unsubscribe\/one-click\?t=/,
    );

    // Running again (e.g. after a restart) sends nothing more.
    await sendPush(deps, push.id);
    expect(outbox).toHaveLength(2);

    const detail = (await admin.call("GET", `/api/admin/pushes/${push.id}`)).json();
    expect(detail.status).toBe("sent");
    expect(detail.stats).toMatchObject({ sent: 2, skipped: 1, failed: 0, queued: 0 });
    // Sent pushes cannot be edited or deleted.
    expect(
      (await admin.call("PUT", `/api/admin/pushes/${push.id}`, { ...complete, version: detail.version }))
        .statusCode,
    ).toBe(409);
    expect((await admin.call("DELETE", `/api/admin/pushes/${push.id}`)).statusCode).toBe(409);

    // Unsubscribing through this push's link is counted on it.
    const res = await t.app.inject({
      method: "POST",
      url: "/api/public/subscription/unsubscribe",
      payload: { token: unsubscribeToken(keys, en.id, push.id) },
    });
    expect(res.statusCode).toBe(200);
    expect((await admin.call("GET", `/api/admin/pushes/${push.id}`)).json().unsubscribeCount).toBe(1);
  });

  it("a delivery that keeps failing is marked failed", async () => {
    await db.subscriber.deleteMany({});
    await subscriber("en");
    const push = (
      await admin.call("POST", "/api/admin/pushes", {
        translations: {
          "zh-Hans": { subject: "标题", body: "正文" },
          en: { subject: "Subject", body: "Body" },
        },
      })
    ).json();
    await admin.call("POST", `/api/admin/pushes/${push.id}/send`, { version: push.version });
    await claimJob(db);
    let calls = 0;
    await sendPush(
      {
        db,
        keys,
        publicOrigin: "https://site.test",
        rate: 1000,
        sleep: async () => {},
        mailer: async () => {
          calls++;
          throw new Error("SES down");
        },
      },
      push.id,
    );
    expect(calls).toBe(4);
    const detail = (await admin.call("GET", `/api/admin/pushes/${push.id}`)).json();
    expect(detail.stats.failed).toBe(1);
  });
});
