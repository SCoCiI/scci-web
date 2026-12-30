import { listAuditQuery } from "@scci/shared";
import type { FastifyPluginAsync } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { requirePermission, requireUser } from "../../auth/session.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { Db } from "../../lib/db.js";
import { parse } from "./http.js";

/** Audit log, A6 (PRD-0004 §11): read-only, newest first, filterable. */
export const auditRoutes: FastifyPluginAsync<{ db: Db; auth: Auth }> = async (app, { db, auth }) => {
  app.get(
    "/api/admin/audit-logs",
    { preHandler: [requireUser(auth), requirePermission("audit:read")] },
    async (request, reply) => {
      const q = parse(reply, listAuditQuery, request.query);
      if (!q) return;
      const where: Prisma.AuditLogWhereInput = {};
      if (q.actorId) where.actorId = q.actorId;
      if (q.action) where.action = { startsWith: q.action };
      if (q.targetId) where.targetId = q.targetId;
      if (q.from || q.to) {
        where.createdAt = {
          ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}),
          ...(q.to ? { lt: new Date(new Date(`${q.to}T00:00:00Z`).getTime() + 24 * 3600 * 1000) } : {}),
        };
      }
      const [total, page] = await Promise.all([
        db.auditLog.count({ where }),
        db.auditLog.findMany({
          where,
          orderBy: { id: "desc" },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
      ]);
      // Names of the accounts the records refer to, for display.
      const ids = [
        ...new Set(
          page.flatMap((r) => [r.actorId, r.targetType === "user" ? r.targetId : null]).filter(Boolean),
        ),
      ] as string[];
      const users = await db.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, email: true },
      });
      const byId = new Map(users.map((u) => [u.id, u]));
      const eventIds = page.filter((r) => r.targetType === "event" && r.targetId).map((r) => r.targetId!);
      const events = eventIds.length
        ? await db.event.findMany({ where: { id: { in: eventIds } }, select: { id: true, slug: true } })
        : [];
      const eventSlug = new Map(events.map((e) => [e.id, e.slug]));
      // Deleted incident records are shown without a link.
      const incidentIds = page
        .filter((r) => r.targetType === "incident" && r.targetId)
        .map((r) => r.targetId!);
      const liveIncidents = new Set(
        incidentIds.length
          ? (await db.incident.findMany({ where: { id: { in: incidentIds } }, select: { id: true } })).map(
              (i) => i.id,
            )
          : [],
      );
      return {
        total,
        page: q.page,
        pageSize: q.pageSize,
        items: page.map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          action: r.action,
          actor: r.actorId ? { id: r.actorId, name: byId.get(r.actorId)?.name ?? r.actorLabel } : null,
          actorLabel: r.actorLabel,
          target:
            r.targetType === "user" && r.targetId
              ? {
                  type: "user",
                  id: r.targetId,
                  name: byId.get(r.targetId)?.name ?? null,
                  email: byId.get(r.targetId)?.email ?? null,
                }
              : r.targetType === "event" && r.targetId
                ? { type: "event", id: r.targetId, name: eventSlug.get(r.targetId) ?? null }
                : r.targetType === "incident" && r.targetId
                  ? { type: "incident", id: r.targetId, exists: liveIncidents.has(r.targetId) }
                  : r.targetType
                    ? { type: r.targetType, id: r.targetId }
                    : null,
          changedFields: (r.changedFields as string[] | null) ?? [],
          ip: r.ip,
        })),
      };
    },
  );
};
