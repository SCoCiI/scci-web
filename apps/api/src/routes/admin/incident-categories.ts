import {
  categoryNamesSchema,
  createCategorySchema,
  hasPermission,
  mergeCategorySchema,
  reorderCategoriesSchema,
} from "@scci/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { requirePermission, requireUser } from "../../auth/session.js";
import { writeAudit, type AuditAction } from "../../audit/audit.js";
import { Prisma, type IncidentCategory } from "../../generated/prisma/client.js";
import type { Db } from "../../lib/db.js";
import { newId } from "../../lib/id.js";
import { parse, sendError } from "./http.js";

/** Incident types, place types and sources, maintained by admins (PRD-0009 §5.5, SPEC-0007 §7.2). */

interface Deps {
  db: Db;
  auth: Auth;
}

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

export const incidentCategoriesRoutes: FastifyPluginAsync<Deps> = async (app, { db, auth }) => {
  app.addHook("preHandler", requireUser(auth));
  app.addHook("preHandler", requirePermission("incident:read"));
  const manage = { preHandler: requirePermission("incident:categories") };

  const audit = (
    request: FastifyRequest,
    action: AuditAction,
    targetId: string,
    changedFields?: string[],
  ) => ({
    actorId: request.currentUser!.id,
    actorLabel: request.currentUser!.name,
    ip: request.ip,
    userAgent: request.headers["user-agent"],
    action,
    targetType: "incident_category" as const,
    targetId,
    changedFields,
  });

  /** How many records use each category. */
  async function usage(): Promise<Map<string, number>> {
    const [types, places, sources] = await Promise.all([
      db.incidentTypeLink.groupBy({ by: ["categoryId"], _count: { _all: true } }),
      db.incident.groupBy({ by: ["placeTypeId"], _count: { _all: true } }),
      db.incident.groupBy({ by: ["sourceId"], _count: { _all: true } }),
    ]);
    return new Map([
      ...types.map((r) => [r.categoryId, r._count._all] as const),
      ...places.map((r) => [r.placeTypeId, r._count._all] as const),
      ...sources.map((r) => [r.sourceId, r._count._all] as const),
    ]);
  }

  const view = (c: IncidentCategory, used?: number) => ({
    id: c.id,
    kind: c.kind,
    nameZhHans: c.nameZhHans,
    nameZhHant: c.nameZhHant,
    nameEn: c.nameEn,
    active: c.active,
    isOther: c.systemKey === "other",
    ...(used === undefined ? {} : { usage: used }),
  });

  async function found(request: FastifyRequest, reply: FastifyReply) {
    const c = await db.incidentCategory.findUnique({ where: { id: (request.params as { id: string }).id } });
    if (!c) void sendError(reply, 404, "NOT_FOUND");
    return c;
  }
  const protectedOther = (reply: FastifyReply, c: IncidentCategory) => {
    if (c.systemKey !== "other") return false;
    void sendError(reply, 409, "CATEGORY_PROTECTED");
    return true;
  };

  app.get("/api/admin/incident-categories", async (request) => {
    const rows = await db.incidentCategory.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] });
    const counts = hasPermission(request.currentUser!.role, "incident:categories") ? await usage() : null;
    return { items: rows.map((c) => view(c, counts ? (counts.get(c.id) ?? 0) : undefined)) };
  });

  app.post("/api/admin/incident-categories", manage, async (request, reply) => {
    const input = parse(reply, createCategorySchema, request.body);
    if (!input) return;
    const last = await db.incidentCategory.findFirst({
      where: { kind: input.kind, systemKey: null },
      orderBy: { sortOrder: "desc" },
    });
    const id = newId();
    try {
      const created = await db.$transaction(async (tx) => {
        const c = await tx.incidentCategory.create({
          data: { id, ...input, sortOrder: (last?.sortOrder ?? 0) + 10 },
        });
        await writeAudit(tx, audit(request, "incident_category.created", id));
        return c;
      });
      return reply.code(201).send(view(created, 0));
    } catch (e) {
      if (isUniqueViolation(e)) return sendError(reply, 409, "CATEGORY_NAME_TAKEN");
      throw e;
    }
  });

  app.put("/api/admin/incident-categories/order", manage, async (request, reply) => {
    const input = parse(reply, reorderCategoriesSchema, request.body);
    if (!input) return;
    const current = await db.incidentCategory.findMany({ where: { kind: input.kind, systemKey: null } });
    const known = new Set(current.map((c) => c.id));
    // The list must be exactly this kind's options, "Other" excepted (it stays last).
    if (
      input.ids.length !== known.size ||
      new Set(input.ids).size !== known.size ||
      !input.ids.every((i) => known.has(i))
    ) {
      return sendError(reply, 400, "VALIDATION_FAILED", "ids");
    }
    await db.$transaction(async (tx) => {
      for (const [i, id] of input.ids.entries()) {
        await tx.incidentCategory.update({ where: { id }, data: { sortOrder: (i + 1) * 10 } });
      }
      await writeAudit(
        tx,
        audit(request, "incident_category.reordered", input.ids[0]!, [`kind:${input.kind}`]),
      );
    });
    return { ok: true };
  });

  app.put("/api/admin/incident-categories/:id", manage, async (request, reply) => {
    const c = await found(request, reply);
    if (!c) return;
    const input = parse(reply, categoryNamesSchema, request.body);
    if (!input) return;
    try {
      const updated = await db.$transaction(async (tx) => {
        const u = await tx.incidentCategory.update({ where: { id: c.id }, data: input });
        await writeAudit(tx, audit(request, "incident_category.renamed", c.id));
        return u;
      });
      return view(updated);
    } catch (e) {
      if (isUniqueViolation(e)) return sendError(reply, 409, "CATEGORY_NAME_TAKEN");
      throw e;
    }
  });

  for (const [path, active, action] of [
    ["deactivate", false, "incident_category.deactivated"],
    ["activate", true, "incident_category.activated"],
  ] as const) {
    app.post(`/api/admin/incident-categories/:id/${path}`, manage, async (request, reply) => {
      const c = await found(request, reply);
      if (!c || protectedOther(reply, c)) return;
      const updated = await db.$transaction(async (tx) => {
        const u = await tx.incidentCategory.update({ where: { id: c.id }, data: { active } });
        await writeAudit(tx, audit(request, action, c.id));
        return u;
      });
      return view(updated);
    });
  }

  /** Moves every record from this category to another of the same kind, then deletes it. */
  app.post("/api/admin/incident-categories/:id/merge", manage, async (request, reply) => {
    const c = await found(request, reply);
    if (!c || protectedOther(reply, c)) return;
    const input = parse(reply, mergeCategorySchema, request.body);
    if (!input) return;
    const into = await db.incidentCategory.findUnique({ where: { id: input.intoId } });
    if (!into || into.kind !== c.kind || into.id === c.id) {
      return sendError(reply, 400, "VALIDATION_FAILED", "intoId");
    }
    const rows = await db.$transaction(async (tx) => {
      let moved = 0;
      if (c.kind === "incident_type") {
        moved = await tx.incidentTypeLink.count({ where: { categoryId: c.id } });
        // A record with both keeps one link to the target.
        const both = await tx.incidentTypeLink.findMany({
          where: { categoryId: into.id },
          select: { incidentId: true },
        });
        await tx.incidentTypeLink.deleteMany({
          where: { categoryId: c.id, incidentId: { in: both.map((b) => b.incidentId) } },
        });
        await tx.incidentTypeLink.updateMany({ where: { categoryId: c.id }, data: { categoryId: into.id } });
      } else {
        const field = c.kind === "place_type" ? "placeTypeId" : "sourceId";
        moved = (await tx.incident.updateMany({ where: { [field]: c.id }, data: { [field]: into.id } }))
          .count;
      }
      await tx.incidentCategory.delete({ where: { id: c.id } });
      await writeAudit(
        tx,
        audit(request, "incident_category.merged", c.id, [`into:${into.id}`, `rows:${moved}`]),
      );
      return moved;
    });
    return { ok: true, rows };
  });

  app.delete("/api/admin/incident-categories/:id", manage, async (request, reply) => {
    const c = await found(request, reply);
    if (!c || protectedOther(reply, c)) return;
    if ((await usage()).get(c.id)) return sendError(reply, 409, "CATEGORY_IN_USE");
    await db.$transaction(async (tx) => {
      await tx.incidentCategory.delete({ where: { id: c.id } });
      await writeAudit(tx, audit(request, "incident_category.deleted", c.id));
    });
    return { ok: true };
  });
};
