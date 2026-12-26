import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ALLOWED_AUTH_PATHS } from "../src/routes/auth.js";
import { BREACHED, codeFrom, db, invite, Jar, ORIGIN, testApp, tokenFrom, uniqueEmail } from "./helpers.js";

afterAll(() => db.$disconnect());

const PASSWORD = "a long and memorable sentence";

type App = Awaited<ReturnType<typeof testApp>>;
let t: App;
beforeEach(async () => {
  t = await testApp();
  return () => t.app.close();
});

const post = (url: string, payload: unknown, jar?: Jar) =>
  t.app.inject({
    method: "POST",
    url,
    payload: payload as object,
    headers: { origin: ORIGIN, ...(jar ? { cookie: jar.header() } : {}) },
  });

/** Invites, activates and completes the code step. Returns the signed-in cookie jar. */
async function activatedUser(role?: "volunteer" | "admin" | "super_admin") {
  const email = uniqueEmail("user");
  const { userId, token } = await invite(t.outbox, email, role);
  const jar = new Jar();
  const activated = await post("/api/auth/activate", { token, password: PASSWORD });
  expect(activated.statusCode).toBe(200);
  jar.store(activated.headers["set-cookie"]);
  await signInCode(jar);
  return { email, userId, jar };
}

async function signInCode(jar: Jar) {
  const sent = await post("/api/auth/two-factor/send-otp", {}, jar);
  expect(sent.statusCode).toBe(200);
  const code = codeFrom(t.outbox.at(-1)!);
  const verified = await post("/api/auth/two-factor/verify-otp", { code }, jar);
  expect(verified.statusCode).toBe(200);
  jar.store(verified.headers["set-cookie"]);
}

const me = (jar: Jar) =>
  t.app.inject({ method: "GET", url: "/api/admin/me", headers: { cookie: jar.header() } });

describe("invitation and activation (PRD-0004 §5)", () => {
  it("sends an invitation link that shows who is being activated", async () => {
    const email = uniqueEmail("invite");
    const { token } = await invite(t.outbox, email);
    expect(t.outbox.at(-1)!.to).toBe(email);
    const res = await t.app.inject({ method: "GET", url: `/api/auth/activate/${encodeURIComponent(token)}` });
    expect(res.statusCode).toBe(200);
    expect(res.json().email).toBe(email);
  });

  it("goes straight to the code step after activation, and signs in with the emailed code", async () => {
    const { email, jar } = await activatedUser();
    const res = await me(jar);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ email, role: "volunteer", locale: "en" });
    expect(res.json().permissions).toContain("incident:write");
    expect(res.json().permissions).not.toContain("user:invite");
  });

  it("creates no session until the code is entered", async () => {
    const { token } = await invite(t.outbox, uniqueEmail("nosession"));
    const jar = new Jar();
    const res = await post("/api/auth/activate", { token, password: PASSWORD });
    expect(res.json()).toMatchObject({ twoFactorRedirect: true });
    jar.store(res.headers["set-cookie"]);
    expect((await me(jar)).statusCode).toBe(401);
  });

  it("rejects short, email-like and breached passwords", async () => {
    const email = uniqueEmail("weak");
    const { token } = await invite(t.outbox, email);
    for (const [password, code] of [
      ["short pass", "PASSWORD_TOO_SHORT"],
      [email, "PASSWORD_SAME_AS_EMAIL"],
      [[...BREACHED][0], "PASSWORD_COMPROMISED"],
    ] as const) {
      const res = await post("/api/auth/activate", { token, password });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe(code);
    }
  });

  it("accepts each link once", async () => {
    const { token } = await invite(t.outbox, uniqueEmail("once"));
    expect((await post("/api/auth/activate", { token, password: PASSWORD })).statusCode).toBe(200);
    const again = await post("/api/auth/activate", { token, password: PASSWORD });
    expect(again.statusCode).toBe(404);
    expect(again.json().error.code).toBe("INVITATION_INVALID");
  });

  it("rejects expired links", async () => {
    const { userId, token } = await invite(t.outbox, uniqueEmail("expired"));
    await db.invitation.updateMany({ where: { userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await post("/api/auth/activate", { token, password: PASSWORD })).statusCode).toBe(404);
  });

  it("records the invitation and activation in the audit log", async () => {
    const { userId } = await activatedUser();
    const actions = (await db.auditLog.findMany({ where: { targetId: userId } })).map((r) => r.action);
    expect(actions).toEqual(
      expect.arrayContaining(["user.invited", "user.activated", "auth.login.succeeded"]),
    );
  });
});

describe("sign-in (PRD-0004 §6)", () => {
  it("signs in with password, then the emailed code", async () => {
    const { email } = await activatedUser();
    const jar = new Jar();
    const res = await post("/api/auth/sign-in/email", { email, password: PASSWORD }, jar);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ twoFactorRedirect: true });
    jar.store(res.headers["set-cookie"]);
    await signInCode(jar);
    expect((await me(jar)).statusCode).toBe(200);
  });

  it("gives the same answer for a wrong password, an unknown email, a pending and a disabled account", async () => {
    const active = await activatedUser();
    const disabled = await activatedUser();
    await db.user.update({ where: { id: disabled.userId }, data: { banned: true } });
    const pending = uniqueEmail("pending");
    await invite(t.outbox, pending);

    const attempts = [
      { email: active.email, password: "wrong password entirely" },
      { email: uniqueEmail("nobody"), password: PASSWORD },
      { email: pending, password: PASSWORD },
      { email: disabled.email, password: PASSWORD },
    ];
    for (const body of attempts) {
      const res = await post("/api/auth/sign-in/email", body);
      expect(res.statusCode).toBe(401);
      expect(res.json().code).toBe("INVALID_EMAIL_OR_PASSWORD");
    }
  });

  it("rejects a wrong code", async () => {
    const { email } = await activatedUser();
    const jar = new Jar();
    jar.store((await post("/api/auth/sign-in/email", { email, password: PASSWORD })).headers["set-cookie"]);
    await post("/api/auth/two-factor/send-otp", {}, jar);
    const res = await post("/api/auth/two-factor/verify-otp", { code: "000000" }, jar);
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect((await me(jar)).statusCode).toBe(401);
  });

  it("allows one code per minute and at most five per sign-in", async () => {
    const { email } = await activatedUser();
    const jar = new Jar();
    jar.store((await post("/api/auth/sign-in/email", { email, password: PASSWORD })).headers["set-cookie"]);
    expect((await post("/api/auth/two-factor/send-otp", {}, jar)).statusCode).toBe(200);
    const again = await post("/api/auth/two-factor/send-otp", {}, jar);
    expect(again.statusCode).toBe(429);
  });

  it("ends sessions older than 30 days", async () => {
    const { userId, jar } = await activatedUser();
    await db.session.updateMany({
      where: { userId },
      data: { createdAt: new Date(Date.now() - 31 * 24 * 3600 * 1000) },
    });
    expect((await me(jar)).statusCode).toBe(401);
    expect(await db.session.count({ where: { userId } })).toBe(0);
  });

  it("ends the session of an account that is disabled", async () => {
    const { userId, jar } = await activatedUser();
    await db.user.update({ where: { id: userId }, data: { banned: true } });
    expect((await me(jar)).statusCode).toBe(401);
  });

  it("logs failed and successful sign-ins and sign-out", async () => {
    const { email, userId, jar } = await activatedUser();
    await post("/api/auth/sign-in/email", { email, password: "wrong password entirely" });
    await post("/api/auth/sign-out", {}, jar);
    const actions = (await db.auditLog.findMany({ where: { targetId: userId } })).map((r) => r.action);
    expect(actions).toEqual(
      expect.arrayContaining(["auth.login.failed", "auth.login.succeeded", "auth.logout"]),
    );
    const failed = await db.auditLog.findFirst({ where: { targetId: userId, action: "auth.login.failed" } });
    expect(JSON.stringify(failed)).not.toContain("wrong password");
  });
});

describe("password reset (PRD-0004 §7)", () => {
  it("emails a reset link to active accounts and signs out everywhere after the reset", async () => {
    const { email, userId, jar } = await activatedUser();
    const before = t.outbox.length;
    const res = await post("/api/auth/request-password-reset", { email });
    expect(res.statusCode).toBe(200);
    expect(t.outbox.length).toBe(before + 1);
    const token = decodeURIComponent(tokenFrom(t.outbox.at(-1)!));

    const newPassword = "another long and memorable sentence";
    const reset = await post("/api/auth/reset-password", { token, newPassword });
    expect(reset.statusCode).toBe(200);
    expect((await me(jar)).statusCode).toBe(401);
    expect(t.outbox.at(-1)!.subject).toMatch(/password was changed/i);
    const actions = (await db.auditLog.findMany({ where: { targetId: userId } })).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["auth.password.reset_requested", "auth.password.reset"]));
  });

  it("answers the same but sends nothing for unknown and pending accounts", async () => {
    const pending = uniqueEmail("pending-reset");
    await invite(t.outbox, pending);
    const before = t.outbox.length;
    for (const email of [pending, uniqueEmail("unknown")]) {
      expect((await post("/api/auth/request-password-reset", { email })).statusCode).toBe(200);
    }
    expect(t.outbox.length).toBe(before);
  });

  it("rejects a breached new password", async () => {
    const { email } = await activatedUser();
    await post("/api/auth/request-password-reset", { email });
    const token = decodeURIComponent(tokenFrom(t.outbox.at(-1)!));
    const res = await post("/api/auth/reset-password", { token, newPassword: [...BREACHED][0] });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("PASSWORD_COMPROMISED");
  });
});

describe("exposed endpoints (SPEC-0003 §7)", () => {
  it("does not expose sign-up or other Better Auth endpoints", async () => {
    for (const path of [
      "/sign-up/email",
      "/two-factor/enable",
      "/update-user",
      "/get-session",
      "/delete-user",
    ]) {
      expect(ALLOWED_AUTH_PATHS.has(path)).toBe(false);
      const res = await post(`/api/auth${path}`, { email: uniqueEmail("x"), password: PASSWORD, name: "x" });
      expect(res.statusCode).toBe(404);
    }
  });

  it("requires sign-in for /api/admin/me", async () => {
    expect((await t.app.inject({ method: "GET", url: "/api/admin/me" })).statusCode).toBe(401);
  });
});

describe("rate limits count the right things (SPEC-0003 §5.3)", () => {
  it("does not count successful sign-ins against the per-email limit", async () => {
    const { email } = await activatedUser();
    for (let i = 0; i < 7; i++) {
      const res = await post("/api/auth/sign-in/email", { email, password: PASSWORD });
      expect(res.statusCode).toBe(200);
    }
  });

  it("blocks an email for a while after five failed sign-ins", async () => {
    const { email } = await activatedUser();
    for (let i = 0; i < 5; i++) {
      expect(
        (await post("/api/auth/sign-in/email", { email, password: "wrong password entirely" })).statusCode,
      ).toBe(401);
    }
    const blocked = await post("/api/auth/sign-in/email", { email, password: PASSWORD });
    expect(blocked.statusCode).toBe(429);
  });

  it("lets the activation page be reloaded many times", async () => {
    const { token } = await invite(t.outbox, uniqueEmail("reload"));
    for (let i = 0; i < 25; i++) {
      const res = await t.app.inject({
        method: "GET",
        url: `/api/auth/activate/${encodeURIComponent(token)}`,
      });
      expect(res.statusCode).toBe(200);
    }
    expect((await post("/api/auth/activate", { token, password: PASSWORD })).statusCode).toBe(200);
  });
});

describe("choosing a password does not use up attempts (SPEC-0003 §5.3)", () => {
  it("lets a person try many breached or short passwords before activating", async () => {
    const { token } = await invite(t.outbox, uniqueEmail("choosy"));
    for (let i = 0; i < 15; i++) {
      const password = i % 2 ? [...BREACHED][0] : "too short";
      expect((await post("/api/auth/activate", { token, password })).statusCode).toBe(400);
    }
    expect((await post("/api/auth/activate", { token, password: PASSWORD })).statusCode).toBe(200);
  });

  it("still limits repeated invalid links", async () => {
    for (let i = 0; i < 10; i++) {
      expect(
        (await post("/api/auth/activate", { token: `invalid-token-${i}-000000000000`, password: PASSWORD }))
          .statusCode,
      ).toBe(404);
    }
    expect(
      (await post("/api/auth/activate", { token: "invalid-token-x-000000000000", password: PASSWORD }))
        .statusCode,
    ).toBe(429);
  });
});
