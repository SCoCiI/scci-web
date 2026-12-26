import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, invite, signedInUser, testApp, tokenFrom, uniqueEmail } from "./helpers.js";

afterAll(() => db.$disconnect());

type App = Awaited<ReturnType<typeof testApp>>;
let t: App;
beforeEach(async () => {
  t = await testApp();
  return () => t.app.close();
});

const auditActions = async (targetId: string) =>
  (await db.auditLog.findMany({ where: { targetId } })).map((r) => r.action);

describe("who can manage whom (PRD-0004 §3)", () => {
  it("volunteers cannot list or invite users, or read the audit log", async () => {
    const v = await signedInUser(t, "volunteer");
    expect((await v.call("GET", "/api/admin/users")).statusCode).toBe(403);
    expect(
      (
        await v.call("POST", "/api/admin/users/invitations", {
          email: uniqueEmail("x"),
          name: "X",
          locale: "en",
        })
      ).statusCode,
    ).toBe(403);
    expect((await v.call("GET", "/api/admin/audit-logs")).statusCode).toBe(403);
  });

  it("admins invite and disable volunteers, but cannot touch admins or appoint", async () => {
    const admin = await signedInUser(t, "admin");
    const volunteer = await signedInUser(t, "volunteer");
    const otherAdmin = await signedInUser(t, "admin");

    expect((await admin.call("POST", `/api/admin/users/${volunteer.userId}/disable`)).statusCode).toBe(200);
    expect((await volunteer.call("GET", "/api/admin/me")).statusCode).toBe(401); // signed out at once
    expect((await admin.call("POST", `/api/admin/users/${volunteer.userId}/enable`)).statusCode).toBe(200);

    expect((await admin.call("POST", `/api/admin/users/${otherAdmin.userId}/disable`)).statusCode).toBe(403);
    expect(
      (await admin.call("POST", `/api/admin/users/${volunteer.userId}/role`, { role: "admin" })).statusCode,
    ).toBe(403);
  });

  it("super admins appoint and remove admins and manage them, but never other super admins", async () => {
    const sa = await signedInUser(t, "super_admin");
    const other = await signedInUser(t, "super_admin");
    const v = await signedInUser(t, "volunteer");

    expect((await sa.call("POST", `/api/admin/users/${v.userId}/role`, { role: "admin" })).statusCode).toBe(
      200,
    );
    expect((await db.user.findUnique({ where: { id: v.userId } }))?.role).toBe("admin");
    expect((await sa.call("POST", `/api/admin/users/${v.userId}/disable`)).statusCode).toBe(200);
    expect((await sa.call("POST", `/api/admin/users/${v.userId}/enable`)).statusCode).toBe(200);
    expect(
      (await sa.call("POST", `/api/admin/users/${v.userId}/role`, { role: "volunteer" })).statusCode,
    ).toBe(200);

    expect((await sa.call("POST", `/api/admin/users/${other.userId}/disable`)).statusCode).toBe(409);
    expect(
      (await sa.call("POST", `/api/admin/users/${v.userId}/role`, { role: "super_admin" })).statusCode,
    ).toBe(400);
    expect(await auditActions(v.userId)).toEqual(
      expect.arrayContaining(["user.role_changed", "user.disabled", "user.enabled"]),
    );
  });

  it("nobody acts on their own account through user management", async () => {
    const sa = await signedInUser(t, "super_admin");
    const res = await sa.call("POST", `/api/admin/users/${sa.userId}/disable`);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("CANNOT_MANAGE_SELF");
  });
});

describe("invitations from the back office (PRD-0004 §5)", () => {
  it("invites, lists as pending, resends and withdraws", async () => {
    const admin = await signedInUser(t, "admin");
    const email = uniqueEmail("pending");
    const invited = await admin.call("POST", "/api/admin/users/invitations", {
      email,
      name: "新人",
      locale: "zh-Hant",
    });
    expect(invited.statusCode).toBe(201);
    const id = invited.json().id as string;
    expect(t.outbox.at(-1)!.to).toBe(email);
    expect(t.outbox.at(-1)!.subject).toBe("邀請你加入 SCCI 志工團隊");

    const list = await admin.call("GET", "/api/admin/users?status=pending");
    expect(list.json().items.find((u: { id: string }) => u.id === id)).toMatchObject({
      status: "pending",
      email,
    });

    const firstToken = decodeURIComponent(tokenFrom(t.outbox.at(-1)!));
    expect((await admin.call("POST", `/api/admin/users/${id}/invitation/resend`)).statusCode).toBe(200);
    // The old link stops working.
    expect(
      (await t.app.inject({ method: "GET", url: `/api/auth/activate/${encodeURIComponent(firstToken)}` }))
        .statusCode,
    ).toBe(404);

    expect((await admin.call("POST", `/api/admin/users/${id}/invitation/revoke`)).statusCode).toBe(200);
    const latest = decodeURIComponent(tokenFrom(t.outbox.at(-1)!));
    expect(
      (await t.app.inject({ method: "GET", url: `/api/auth/activate/${encodeURIComponent(latest)}` }))
        .statusCode,
    ).toBe(404);
    expect(await auditActions(id)).toEqual(
      expect.arrayContaining(["user.invited", "user.invitation_resent", "user.invitation_revoked"]),
    );
  });

  it("refuses an email that is already used", async () => {
    const admin = await signedInUser(t, "admin");
    const res = await admin.call("POST", "/api/admin/users/invitations", {
      email: admin.email,
      name: "Dup",
      locale: "en",
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("EMAIL_IN_USE");
  });

  it("validates input with the shared schema", async () => {
    const admin = await signedInUser(t, "admin");
    const res = await admin.call("POST", "/api/admin/users/invitations", {
      email: "not-an-email",
      name: "",
      locale: "fr",
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("own settings (PRD-0004 §10)", () => {
  it("changes name and language", async () => {
    const me = await signedInUser(t);
    expect((await me.call("PATCH", "/api/admin/me", { name: "新名字", locale: "zh-Hant" })).statusCode).toBe(
      200,
    );
    expect((await me.call("GET", "/api/admin/me")).json()).toMatchObject({
      name: "新名字",
      locale: "zh-Hant",
    });
    const log = await db.auditLog.findFirst({
      where: { targetId: me.userId, action: "user.settings_changed" },
    });
    expect(log?.changedFields).toEqual(["name", "locale"]);
  });

  it("changes email only after the new address confirms, then tells the old one and signs out", async () => {
    const me = await signedInUser(t);
    const newEmail = uniqueEmail("new");
    expect(
      (await me.call("POST", "/api/admin/me/email", { newEmail, currentPassword: "wrong password here" }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await me.call("POST", "/api/admin/me/email", {
          newEmail,
          currentPassword: "a long and memorable sentence",
        })
      ).statusCode,
    ).toBe(200);
    expect(t.outbox.at(-1)!.to).toBe(newEmail);
    expect((await db.user.findUnique({ where: { id: me.userId } }))?.email).toBe(me.email); // not yet

    const token = decodeURIComponent(tokenFrom(t.outbox.at(-1)!));
    const confirmed = await t.app.inject({
      method: "POST",
      url: "/api/auth/confirm-email",
      payload: { token },
    });
    expect(confirmed.statusCode).toBe(200);
    expect((await db.user.findUnique({ where: { id: me.userId } }))?.email).toBe(newEmail);
    expect(t.outbox.at(-1)!.to).toBe(me.email); // notice to the old address
    expect((await me.call("GET", "/api/admin/me")).statusCode).toBe(401);
    // The link works once.
    expect(
      (await t.app.inject({ method: "POST", url: "/api/auth/confirm-email", payload: { token } })).statusCode,
    ).toBe(404);
  });

  it("lists own sessions and signs out another device", async () => {
    const me = await signedInUser(t);
    const sessions = (await me.call("GET", "/api/admin/me/sessions")).json().items as {
      id: string;
      current: boolean;
    }[];
    expect(sessions.some((s) => s.current)).toBe(true);
    const other = await db.session.create({
      data: {
        id: crypto.randomUUID(),
        token: crypto.randomUUID(),
        userId: me.userId,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    expect((await me.call("DELETE", `/api/admin/me/sessions/${other.id}`)).statusCode).toBe(200);
    expect(await db.session.count({ where: { id: other.id } })).toBe(0);
  });
});

describe("audit log (PRD-0004 §11)", () => {
  it("lists newest first with names and filters by action", async () => {
    const admin = await signedInUser(t, "admin");
    const { userId } = await invite(t.outbox, uniqueEmail("logged"));
    await admin.call("POST", `/api/admin/users/${userId}/invitation/revoke`);
    const res = await admin.call("GET", `/api/admin/audit-logs?targetId=${userId}`);
    expect(res.statusCode).toBe(200);
    const items = res.json().items as { action: string; actor: { name: string } | null }[];
    expect(items[0]!.action).toBe("user.invitation_revoked");
    expect(items[0]!.actor?.name).toBe("Test Volunteer");
    const filtered = (
      await admin.call("GET", `/api/admin/audit-logs?targetId=${userId}&action=user.invited`)
    ).json().items;
    expect(filtered.map((i: { action: string }) => i.action)).toEqual(["user.invited"]);
  });
});
