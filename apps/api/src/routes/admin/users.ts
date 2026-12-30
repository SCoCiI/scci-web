import {
  adminChangeEmailSchema,
  hasPermission,
  inviteSchema,
  listUsersQuery,
  setRoleSchema,
  type Permission,
} from "@scci/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { EmailInUseError as EmailChangeInUse, requestEmailChange } from "../../auth/email-change.js";
import { EmailInUseError, INVITATION_TTL_MS, inviteUser } from "../../auth/invitations.js";
import { requireUser, type CurrentUser } from "../../auth/session.js";
import { writeAudit, type AuditAction } from "../../audit/audit.js";
import type { Prisma, User } from "../../generated/prisma/client.js";
import type { Db } from "../../lib/db.js";
import { newId } from "../../lib/id.js";
import { newToken } from "../../lib/tokens.js";
import type { Mailer } from "../../mail/mailer.js";
import { render, templates } from "../../mail/templates.js";
import { parse, sendError } from "./http.js";

/** User management, A2 (PRD-0004 §3, §5, §9; SPEC-0003 §5.2, §7). */

interface Deps {
  db: Db;
  auth: Auth;
  mailer: Mailer;
  adminOrigin: string;
}

type Kind = "invitation" | "account" | "role";

/**
 * Who may act on whom (PRD-0004 §3). Returns an error code, or null when allowed.
 * - nobody acts on themselves or on a Super Admin (only the maintenance script can);
 * - invitations: `user:invite`, pending accounts only;
 * - disable, restore, sessions, email: `user:disable` for volunteers, Super Admin for admins;
 * - roles: `admin:appoint`, active volunteers and admins only.
 */
export function denial(actor: CurrentUser, target: User, kind: Kind): string | null {
  if (target.id === actor.id) return "CANNOT_MANAGE_SELF";
  if (target.role === "super_admin") return "CANNOT_MANAGE_SUPER_ADMIN";
  const need = (p: Permission) => (hasPermission(actor.role, p) ? null : "FORBIDDEN");
  if (kind === "invitation")
    return need("user:invite") ?? (target.status === "pending" ? null : "NOT_PENDING");
  if (kind === "role") {
    return need("admin:appoint") ?? (target.status === "active" && !target.banned ? null : "NOT_ACTIVE");
  }
  if (target.role === "admin") return actor.role === "super_admin" ? null : "FORBIDDEN";
  return need("user:disable");
}

const statusOf = (u: Pick<User, "banned" | "status">) => (u.banned ? "disabled" : u.status);

export const usersRoutes: FastifyPluginAsync<Deps> = async (app, { db, auth, mailer, adminOrigin }) => {
  app.addHook("preHandler", requireUser(auth));

  const actorOf = (request: FastifyRequest) => request.currentUser!;
  const auditBase = (request: FastifyRequest) => ({
    actorId: actorOf(request).id,
    actorLabel: actorOf(request).name,
    ip: request.ip,
    userAgent: request.headers["user-agent"],
  });

  /** Loads the target and applies `denial`; sends the error and returns null when refused. */
  async function target(request: FastifyRequest, reply: Parameters<typeof sendError>[0], kind: Kind) {
    const { id } = request.params as { id: string };
    const user = await db.user.findUnique({ where: { id } });
    if (!user) {
      void sendError(reply, 404, "NOT_FOUND");
      return null;
    }
    const code = denial(actorOf(request), user, kind);
    if (code) {
      void sendError(reply, code === "FORBIDDEN" ? 403 : 409, code);
      return null;
    }
    return user;
  }

  async function audited(
    request: FastifyRequest,
    action: AuditAction,
    targetId: string,
    change: (tx: Prisma.TransactionClient) => Promise<unknown>,
    changedFields?: string[],
  ) {
    await db.$transaction(async (tx) => {
      await change(tx);
      await writeAudit(tx, { ...auditBase(request), action, targetType: "user", targetId, changedFields });
    });
  }

  app.get("/api/admin/users", async (request, reply) => {
    const actor = actorOf(request);
    if (!hasPermission(actor.role, "user:invite") && !hasPermission(actor.role, "user:disable")) {
      return sendError(reply, 403, "FORBIDDEN");
    }
    const q = parse(reply, listUsersQuery, request.query);
    if (!q) return;
    const where: Prisma.UserWhereInput = { anonymizedAt: null };
    if (q.role) where.role = q.role;
    if (q.status === "disabled") where.banned = true;
    else if (q.status) Object.assign(where, { status: q.status, banned: false });
    const [total, page] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where,
        orderBy: { id: "desc" }, // UUID v7: newest first
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          invitations: { where: { usedAt: null, revokedAt: null }, orderBy: { createdAt: "desc" }, take: 1 },
        },
      }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: page.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        status: statusOf(u),
        /** False for accounts that never set a password (a withdrawn invitation shows as disabled). */
        activated: u.status === "active",
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        invitationExpiresAt: u.invitations[0]?.expiresAt ?? null,
      })),
    };
  });

  app.post("/api/admin/users/invitations", async (request, reply) => {
    const actor = actorOf(request);
    if (!hasPermission(actor.role, "user:invite")) return sendError(reply, 403, "FORBIDDEN");
    const body = parse(reply, inviteSchema, request.body);
    if (!body) return;
    try {
      const { userId } = await inviteUser(db, mailer, adminOrigin, {
        ...body,
        inviter: { id: actor.id, label: actor.name, displayName: actor.name },
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });
      return reply.code(201).send({ id: userId });
    } catch (error) {
      if (error instanceof EmailInUseError) return sendError(reply, 409, "EMAIL_IN_USE");
      throw error;
    }
  });

  app.post("/api/admin/users/:id/invitation/resend", async (request, reply) => {
    const user = await target(request, reply, "invitation");
    if (!user) return;
    const { token, hash } = newToken();
    await audited(request, "user.invitation_resent", user.id, async (tx) => {
      await tx.invitation.updateMany({
        where: { userId: user.id, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.invitation.create({
        data: {
          id: newId(),
          userId: user.id,
          tokenHash: hash,
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
          invitedById: actorOf(request).id,
        },
      });
      // A withdrawn invitation can be sent again.
      await tx.user.update({ where: { id: user.id }, data: { banned: false } });
    });
    const locale = user.locale === "zh-Hant" || user.locale === "en" ? user.locale : "zh-Hans";
    const url = `${adminOrigin}/activate?token=${encodeURIComponent(token)}`;
    await mailer({
      to: user.email,
      ...render(
        locale,
        templates.invitation(locale, { name: user.name, inviter: actorOf(request).name, url }),
      ),
    });
    return { ok: true };
  });

  app.post("/api/admin/users/:id/invitation/revoke", async (request, reply) => {
    const user = await target(request, reply, "invitation");
    if (!user) return;
    await audited(request, "user.invitation_revoked", user.id, async (tx) => {
      await tx.invitation.updateMany({
        where: { userId: user.id, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.user.update({ where: { id: user.id }, data: { banned: true } });
    });
    return { ok: true };
  });

  app.post("/api/admin/users/:id/disable", async (request, reply) => {
    const user = await target(request, reply, "account");
    if (!user) return;
    await audited(
      request,
      "user.disabled",
      user.id,
      async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { banned: true } });
        await tx.session.deleteMany({ where: { userId: user.id } });
      },
      ["banned"],
    );
    return { ok: true };
  });

  app.post("/api/admin/users/:id/enable", async (request, reply) => {
    const user = await target(request, reply, "account");
    if (!user) return;
    await audited(
      request,
      "user.enabled",
      user.id,
      (tx) => tx.user.update({ where: { id: user.id }, data: { banned: false } }),
      ["banned"],
    );
    return { ok: true };
  });

  app.post("/api/admin/users/:id/revoke-sessions", async (request, reply) => {
    const user = await target(request, reply, "account");
    if (!user) return;
    await audited(request, "user.sessions_revoked", user.id, (tx) =>
      tx.session.deleteMany({ where: { userId: user.id } }),
    );
    return { ok: true };
  });

  app.post("/api/admin/users/:id/email", async (request, reply) => {
    const user = await target(request, reply, "account");
    if (!user) return;
    const body = parse(reply, adminChangeEmailSchema, request.body);
    if (!body) return;
    try {
      await requestEmailChange(db, mailer, adminOrigin, {
        userId: user.id,
        newEmail: body.newEmail,
        requestedBy: { id: actorOf(request).id, label: actorOf(request).name },
        ip: request.ip,
      });
    } catch (error) {
      if (error instanceof EmailChangeInUse) return sendError(reply, 409, "EMAIL_IN_USE");
      throw error;
    }
    return { ok: true };
  });

  app.post("/api/admin/users/:id/role", async (request, reply) => {
    const user = await target(request, reply, "role");
    if (!user) return;
    const body = parse(reply, setRoleSchema, request.body);
    if (!body) return;
    if (user.role === body.role) return { ok: true };
    await audited(
      request,
      "user.role_changed",
      user.id,
      async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { role: body.role } });
        // The new role applies from the next sign-in.
        await tx.session.deleteMany({ where: { userId: user.id } });
      },
      ["role"],
    );
    return { ok: true };
  });
};
