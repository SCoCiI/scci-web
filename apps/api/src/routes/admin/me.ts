import { changeEmailSchema, updateProfileSchema } from "@scci/shared";
import type { FastifyPluginAsync } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { EmailInUseError, requestEmailChange } from "../../auth/email-change.js";
import { requireUser } from "../../auth/session.js";
import { writeAudit } from "../../audit/audit.js";
import type { Db } from "../../lib/db.js";
import type { Mailer } from "../../mail/mailer.js";
import { parse, sendError } from "./http.js";

/** The signed-in user's own account, A8 (PRD-0004 §10, SPEC-0003 §7). */
export const meRoutes: FastifyPluginAsync<{
  db: Db;
  auth: Auth;
  mailer: Mailer;
  adminOrigin: string;
}> = async (app, { db, auth, mailer, adminOrigin }) => {
  app.addHook("preHandler", requireUser(auth));

  app.get("/api/admin/me", async (request) => {
    const { id, name, email, role, locale, permissions } = request.currentUser!;
    return { id, name, email, role, locale, permissions };
  });

  app.patch("/api/admin/me", async (request, reply) => {
    const body = parse(reply, updateProfileSchema, request.body);
    if (!body) return;
    const me = request.currentUser!;
    const changed = Object.keys(body).filter((k) => body[k as keyof typeof body] !== undefined);
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: me.id }, data: body });
      await writeAudit(tx, {
        action: "user.settings_changed",
        actorId: me.id,
        actorLabel: body.name ?? me.name,
        targetType: "user",
        targetId: me.id,
        changedFields: changed,
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });
    });
    return { ok: true };
  });

  app.post("/api/admin/me/email", async (request, reply) => {
    const body = parse(reply, changeEmailSchema, request.body);
    if (!body) return;
    const me = request.currentUser!;
    const account = await db.account.findFirst({ where: { userId: me.id, providerId: "credential" } });
    const ctx = await auth.$context;
    if (
      !account?.password ||
      !(await ctx.password.verify({ hash: account.password, password: body.currentPassword }))
    ) {
      return sendError(reply, 400, "INVALID_PASSWORD");
    }
    try {
      await requestEmailChange(db, mailer, adminOrigin, {
        userId: me.id,
        newEmail: body.newEmail,
        requestedBy: { id: me.id, label: me.name },
        ip: request.ip,
      });
    } catch (error) {
      if (error instanceof EmailInUseError) return sendError(reply, 409, "EMAIL_IN_USE");
      throw error;
    }
    return { ok: true };
  });

  app.get("/api/admin/me/sessions", async (request) => {
    const me = request.currentUser!;
    const sessions = await db.session.findMany({
      where: { userId: me.id, expiresAt: { gt: new Date() } },
      orderBy: { updatedAt: "desc" },
      select: { id: true, userAgent: true, createdAt: true, updatedAt: true },
    });
    return { items: sessions.map((s) => ({ ...s, current: s.id === me.sessionId })) };
  });

  app.delete("/api/admin/me/sessions/:id", async (request, reply) => {
    const me = request.currentUser!;
    const { id } = request.params as { id: string };
    const { count } = await db.session.deleteMany({ where: { id, userId: me.id } });
    if (!count) return sendError(reply, 404, "NOT_FOUND");
    await writeAudit(db, {
      action: "user.sessions_revoked",
      actorId: me.id,
      actorLabel: me.name,
      targetType: "user",
      targetId: me.id,
      ip: request.ip,
      userAgent: request.headers["user-agent"],
    });
    return { ok: true };
  });
};
