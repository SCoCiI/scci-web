import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { deleteExpiredRequests } from "../src/subscribers/cleanup.js";
import { decryptEmail, deriveKeys, emailLookup, unsubscribeToken } from "../src/subscribers/crypto.js";
import type { OutgoingMail } from "../src/mail/mailer.js";
import { config, db } from "./helpers.js";

// PRD-0007 §2–§3, SPEC-0006 §5.1

const SECRET = "ab".repeat(32);
const keys = deriveKeys(SECRET);
let app: Awaited<ReturnType<typeof buildApp>>["app"];
const outbox: OutgoingMail[] = [];
let captchaOk = true;

beforeAll(async () => {
  ({ app } = await buildApp({
    config: loadConfig({
      ...process.env,
      ...config,
      SUBSCRIBER_SECRET: SECRET,
      PUBLIC_ORIGIN: "https://site.test",
    } as never),
    db,
    logger: false,
    mailer: async (m) => void outbox.push(m),
    isBreached: async () => false,
    verifyTurnstile: async () => captchaOk,
    revalidate: async () => {},
  }));
});
afterAll(() => app.close());

const setFlag = (state: "off" | "limited" | "on") =>
  db.featureFlag.upsert({
    where: { key: "subscription" },
    create: { key: "subscription", state },
    update: { state },
  });
beforeEach(async () => {
  captchaOk = true;
  await setFlag("on");
});
afterAll(() => setFlag("off"));

let n = 0;
const email = () => `sub-${Date.now().toString(36)}-${n++}@example.test`;
const post = (url: string, payload: object, ip = `10.0.${n % 250}.${(n * 7) % 250}`) =>
  app.inject({ method: "POST", url: `/api/public/subscription/${url}`, payload, remoteAddress: ip });
const subscribe = (address: string, locale = "zh-Hans") =>
  post("subscribe", { email: address, locale, consent: true, captchaToken: "x" });
const tokenFrom = (mail: OutgoingMail) => decodeURIComponent(/token=([^\s"&]+)/.exec(mail.text)![1]!);

describe("subscribing", () => {
  it("sends a confirmation email in the chosen language and stores the email encrypted", async () => {
    const address = email();
    const res = await subscribe(address, "en");
    expect(res.statusCode).toBe(202);
    const mail = outbox.at(-1)!;
    expect(mail.to).toBe(address);
    expect(mail.subject).toMatch(/confirm your subscription/i);
    expect(mail.text).toContain("https://site.test/en/subscribe/confirm?token=");
    const row = await db.subscriber.findUnique({ where: { emailLookup: emailLookup(keys, address) } });
    expect(row?.status).toBe("pending");
    expect(row?.emailEncrypted).not.toContain("example");
    expect(decryptEmail(keys, row!.emailEncrypted)).toBe(address);
    expect(row?.policyVersion).toBeTruthy();
  });

  it("confirming subscribes; the link works once", async () => {
    const address = email();
    await subscribe(address);
    const token = tokenFrom(outbox.at(-1)!);
    expect((await post("confirm", { token })).statusCode).toBe(200);
    const row = await db.subscriber.findUnique({ where: { emailLookup: emailLookup(keys, address) } });
    expect(row?.status).toBe("confirmed");
    expect(row?.confirmedAt).toBeTruthy();
    expect((await post("confirm", { token })).json().error.code).toBe("INVALID_TOKEN");
  });

  it("an existing subscriber gets no email, and the answer is the same", async () => {
    const address = email();
    await subscribe(address);
    await post("confirm", { token: tokenFrom(outbox.at(-1)!) });
    const before = outbox.length;
    const res = await subscribe(address);
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ ok: true });
    expect(outbox.length).toBe(before);
  });

  it("a new request replaces the old link; at most 3 emails per address a day", async () => {
    const address = email();
    await subscribe(address);
    const first = tokenFrom(outbox.at(-1)!);
    await subscribe(address);
    expect((await post("confirm", { token: first })).statusCode).toBe(400);
    await subscribe(address);
    const before = outbox.length;
    expect((await subscribe(address)).statusCode).toBe(202);
    expect(outbox.length).toBe(before);
  });

  it("expired links fail and the requests are deleted", async () => {
    const address = email();
    await subscribe(address);
    const token = tokenFrom(outbox.at(-1)!);
    await db.subscriber.update({
      where: { emailLookup: emailLookup(keys, address) },
      data: { confirmExpiresAt: new Date(Date.now() - 1000) },
    });
    expect((await post("confirm", { token })).statusCode).toBe(400);
    expect(await deleteExpiredRequests(db)).toBeGreaterThan(0);
    expect(await db.subscriber.findUnique({ where: { emailLookup: emailLookup(keys, address) } })).toBeNull();
  });

  it("requires consent, a supported language and a passed captcha", async () => {
    expect((await post("subscribe", { email: email(), locale: "zh-Hans", consent: false })).statusCode).toBe(
      400,
    );
    expect((await post("subscribe", { email: email(), locale: "zh-Hant", consent: true })).statusCode).toBe(
      400,
    );
    captchaOk = false;
    expect((await subscribe(email())).json().error.code).toBe("CAPTCHA_FAILED");
  });

  it("is hidden while the flag is off", async () => {
    await setFlag("off");
    expect((await subscribe(email())).statusCode).toBe(404);
    expect((await post("confirm", { token: "x".repeat(20) })).statusCode).toBe(404);
  });
});

describe("unsubscribing", () => {
  async function confirmed() {
    const address = email();
    await subscribe(address);
    await post("confirm", { token: tokenFrom(outbox.at(-1)!) });
    return (await db.subscriber.findUnique({ where: { emailLookup: emailLookup(keys, address) } }))!;
  }

  it("deletes the subscriber, even with the flag off, and can be repeated", async () => {
    const row = await confirmed();
    await setFlag("off");
    const token = unsubscribeToken(keys, row.id, null);
    expect((await post("unsubscribe", { token })).statusCode).toBe(200);
    expect(await db.subscriber.findUnique({ where: { id: row.id } })).toBeNull();
    expect((await post("unsubscribe", { token })).statusCode).toBe(200);
  });

  it("supports RFC 8058 one-click unsubscribe", async () => {
    const row = await confirmed();
    const res = await app.inject({
      method: "POST",
      url: `/api/public/subscription/unsubscribe/one-click?t=${encodeURIComponent(unsubscribeToken(keys, row.id, null))}`,
      payload: "List-Unsubscribe=One-Click",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    expect(res.statusCode).toBe(200);
    expect(await db.subscriber.findUnique({ where: { id: row.id } })).toBeNull();
  });

  it("refuses forged tokens", async () => {
    const row = await confirmed();
    const forged = unsubscribeToken(deriveKeys("cd".repeat(32)), row.id, null);
    expect((await post("unsubscribe", { token: forged })).statusCode).toBe(400);
    expect(await db.subscriber.findUnique({ where: { id: row.id } })).not.toBeNull();
  });
});
