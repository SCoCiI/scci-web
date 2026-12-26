import { FEATURE_FLAGS, FLAG_STATES, isFeatureFlag, previewExpiry, signPreviewToken } from "@scci/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Auth } from "../../auth/auth.js";
import { requirePermission, requireUser } from "../../auth/session.js";
import { writeAudit } from "../../audit/audit.js";
import type { Revalidate } from "../../events/revalidate.js";
import { readFlags, readPreviewGeneration } from "../../flags/flags.js";
import type { Db } from "../../lib/db.js";
import { parse, sendError } from "./http.js";

/** Feature flags, A7 (PRD-0006 §4–§5, SPEC-0005 §5.1). */

interface Deps {
  db: Db;
  auth: Auth;
  revalidate: Revalidate;
  previewSecret?: string;
  publicOrigin: string;
}

const setStateSchema = z.object({ state: z.enum(FLAG_STATES) });

export const flagsRoutes: FastifyPluginAsync<Deps> = async (
  app,
  { db, auth, revalidate, previewSecret, publicOrigin },
) => {
  app.addHook("preHandler", requireUser(auth));
  app.addHook("preHandler", requirePermission("flag:manage"));

  const auditBase = (request: FastifyRequest) => ({
    actorId: request.currentUser!.id,
    actorLabel: request.currentUser!.name,
    ip: request.ip,
    userAgent: request.headers["user-agent"],
  });

  app.get("/api/admin/flags", async () => {
    const [flags, rows, generation] = await Promise.all([
      readFlags(db),
      db.featureFlag.findMany({ include: { updatedBy: { select: { id: true, name: true } } } }),
      readPreviewGeneration(db),
    ]);
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return {
      items: FEATURE_FLAGS.map((key) => ({
        key,
        state: flags[key],
        updatedAt: byKey.get(key)?.updatedAt ?? null,
        updatedBy: byKey.get(key)?.updatedBy ?? null,
      })),
      previewGeneration: generation,
      previewAvailable: Boolean(previewSecret),
    };
  });

  app.put("/api/admin/flags/:key", async (request, reply) => {
    const { key } = request.params as { key: string };
    if (!isFeatureFlag(key)) return sendError(reply, 404, "NOT_FOUND");
    const body = parse(reply, setStateSchema, request.body);
    if (!body) return;
    const before = (await readFlags(db))[key];
    if (before !== body.state) {
      await db.$transaction(async (tx) => {
        await tx.featureFlag.upsert({
          where: { key },
          create: { key, state: body.state, updatedById: request.currentUser!.id },
          update: { state: body.state, updatedById: request.currentUser!.id },
        });
        // A flag's state is neither personal nor sensitive, so the change itself is recorded.
        await writeAudit(tx, {
          ...auditBase(request),
          action: "flag.changed",
          targetType: "flag",
          targetId: key,
          changedFields: [`state:${before}→${body.state}`],
        });
      });
      await revalidate("all");
    }
    return { key, state: body.state };
  });

  app.post("/api/admin/flags/preview-links", async (request, reply) => {
    if (!previewSecret) return sendError(reply, 503, "PREVIEW_UNAVAILABLE");
    const generation = await readPreviewGeneration(db);
    const e = previewExpiry("link");
    const token = await signPreviewToken(previewSecret, { k: "link", g: generation, e });
    await writeAudit(db, { ...auditBase(request), action: "flag.preview_link_created" });
    return {
      url: `${publicOrigin}/preview?token=${encodeURIComponent(token)}`,
      expiresAt: new Date(e * 1000).toISOString(),
    };
  });

  app.post("/api/admin/flags/preview/revoke", async (request) => {
    const state = await db.$transaction(async (tx) => {
      const next = await tx.previewState.update({ where: { id: 1 }, data: { generation: { increment: 1 } } });
      await writeAudit(tx, { ...auditBase(request), action: "flag.preview_revoked" });
      return next;
    });
    await revalidate("all");
    return { previewGeneration: state.generation };
  });
};
