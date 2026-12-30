import { FEATURE_FLAGS, PREVIEW_COOKIE, signPreviewToken, verifyPreviewToken } from "@scci/shared";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { readPreviewGeneration, requireFlag } from "../src/flags/flags.js";
import { config, db, signedInUser } from "./helpers.js";

// SPEC-0005 §5: flags in the back office, the public endpoint and requireFlag.

// Built at runtime so the secret scanner does not mistake a test value for a real key.
const SECRET = "preview-".repeat(6);
let t: Awaited<ReturnType<typeof buildApp>> & { outbox: never[]; scopes: string[] };
let volunteer: Awaited<ReturnType<typeof signedInUser>>;
let admin: Awaited<ReturnType<typeof signedInUser>>;

beforeAll(async () => {
  const scopes: string[] = [];
  const outbox: never[] = [];
  const built = await buildApp({
    config: loadConfig({
      ...process.env,
      ...config,
      PREVIEW_SECRET: SECRET,
      PUBLIC_ORIGIN: "https://site.test",
    } as never),
    db,
    logger: false,
    mailer: async (m) => void outbox.push(m as never),
    isBreached: async () => false,
    verifyTurnstile: async () => true,
    revalidate: async (scope = "events") => void scopes.push(scope),
  });
  t = { ...built, outbox, scopes };
  volunteer = await signedInUser(t as never, "volunteer");
  admin = await signedInUser(t as never, "admin");
});
afterAll(async () => {
  await t.app.close();
});

const publicFlags = async () => (await t.app.inject({ method: "GET", url: "/api/public/flags" })).json();

describe("feature flags", () => {
  it("only admins can see and change them", async () => {
    expect((await volunteer.call("GET", "/api/admin/flags")).statusCode).toBe(403);
    expect((await volunteer.call("PUT", "/api/admin/flags/subscription", { state: "on" })).statusCode).toBe(
      403,
    );
    const list = (await admin.call("GET", "/api/admin/flags")).json();
    expect(list.items.map((f: { key: string }) => f.key)).toEqual([...FEATURE_FLAGS]);
  });

  it("unknown keys and states are refused", async () => {
    expect((await admin.call("PUT", "/api/admin/flags/nope", { state: "on" })).statusCode).toBe(404);
    expect((await admin.call("PUT", "/api/admin/flags/subscription", { state: "maybe" })).statusCode).toBe(
      400,
    );
  });

  it("changing a flag is public at once, logged with old and new state, and refreshes every page", async () => {
    await admin.call("PUT", "/api/admin/flags/subscription", { state: "off" });
    const before = t.scopes.length;
    const res = await admin.call("PUT", "/api/admin/flags/subscription", { state: "limited" });
    expect(res.json()).toEqual({ key: "subscription", state: "limited" });
    expect((await publicFlags()).flags.subscription).toBe("limited");
    expect(t.scopes.slice(before)).toEqual(["all"]);
    const log = await db.auditLog.findFirst({ where: { action: "flag.changed" }, orderBy: { id: "desc" } });
    expect(log?.targetId).toBe("subscription");
    expect(log?.changedFields).toEqual(["state:off→limited"]);
    // Setting the same state again changes nothing.
    await admin.call("PUT", "/api/admin/flags/subscription", { state: "limited" });
    expect(t.scopes.length - before).toBe(1);
  });

  it("preview links are signed for 7 days; revoking raises the generation", async () => {
    const generation = await readPreviewGeneration(db);
    const res = (await admin.call("POST", "/api/admin/flags/preview-links")).json();
    const token = new URL(res.url).searchParams.get("token");
    expect(res.url.startsWith("https://site.test/preview?token=")).toBe(true);
    expect(await verifyPreviewToken(SECRET, token, { kind: "link", generation })).not.toBeNull();
    expect(new Date(res.expiresAt).getTime() - Date.now()).toBeGreaterThan(6.9 * 864e5);

    const revoked = (await admin.call("POST", "/api/admin/flags/preview/revoke")).json();
    expect(revoked.previewGeneration).toBe(generation + 1);
    expect((await publicFlags()).previewGeneration).toBe(generation + 1);
    expect(await verifyPreviewToken(SECRET, token, { kind: "link", generation: generation + 1 })).toBeNull();
    const actions = (await db.auditLog.findMany({ where: { action: { startsWith: "flag.preview" } } })).map(
      (l) => l.action,
    );
    expect(actions).toEqual(expect.arrayContaining(["flag.preview_link_created", "flag.preview_revoked"]));
  });
});

describe("requireFlag (SPEC-0005 §5.3)", () => {
  const probe = Fastify();
  beforeAll(async () => {
    probe.get("/probe", { preHandler: requireFlag(db, SECRET, "subscription") }, async () => ({ ok: true }));
    await probe.ready();
  });
  afterAll(() => probe.close());
  const hit = (cookie?: string) =>
    probe.inject({ method: "GET", url: "/probe", headers: cookie ? { cookie } : {} });

  it("off: nobody; limited: testers only; on: everyone", async () => {
    const generation = await readPreviewGeneration(db);
    const session = await signPreviewToken(SECRET, {
      k: "session",
      g: generation,
      e: Math.floor(Date.now() / 1000) + 60,
    });
    const tester = `${PREVIEW_COOKIE}=${encodeURIComponent(session)}`;

    await admin.call("PUT", "/api/admin/flags/subscription", { state: "off" });
    expect((await hit()).statusCode).toBe(404);
    expect((await hit(tester)).statusCode).toBe(404);

    await admin.call("PUT", "/api/admin/flags/subscription", { state: "limited" });
    expect((await hit()).statusCode).toBe(404);
    expect((await hit(tester)).statusCode).toBe(200);
    // A link token is not a session cookie.
    const link = await signPreviewToken(SECRET, {
      k: "link",
      g: generation,
      e: Math.floor(Date.now() / 1000) + 60,
    });
    expect((await hit(`${PREVIEW_COOKIE}=${encodeURIComponent(link)}`)).statusCode).toBe(404);

    await admin.call("PUT", "/api/admin/flags/subscription", { state: "on" });
    expect((await hit()).statusCode).toBe(200);
    await admin.call("PUT", "/api/admin/flags/subscription", { state: "off" });
  });
});
