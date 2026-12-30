import {
  listPushesQuery,
  missingPushFields,
  previewPushSchema,
  pushFieldsSchema,
  savePushSchema,
  sendPushSchema,
  SUBSCRIPTION_LOCALES,
  testPushSchema,
  type PushTextInput,
  type SubscriptionLocale,
} from "@scci/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { requirePermission, requireUser } from "../../auth/session.js";
import { writeAudit, type AuditAction } from "../../audit/audit.js";
import { checkBody } from "../../events/markdown.js";
import type { Push, PushTranslation } from "../../generated/prisma/client.js";
import { enqueueJob } from "../../jobs/queue.js";
import type { Db } from "../../lib/db.js";
import { newId } from "../../lib/id.js";
import type { Mailer } from "../../mail/mailer.js";
import { renderPushEmail } from "../../mail/push-email.js";
import { pushLinks } from "../../pushes/send.js";
import type { SubscriberKeys } from "../../subscribers/crypto.js";
import { parse, sendError } from "./http.js";

/** Push emails, A5 (PRD-0007 §4, SPEC-0006 §5.2). */

interface Deps {
  db: Db;
  auth: Auth;
  /** Sends test emails from news@scci.ie. */
  pushMailer: Mailer;
  keys: SubscriberKeys;
  publicOrigin: string;
}

type PushWithText = Push & { translations: PushTranslation[] };

const textOf = (p: PushWithText) =>
  Object.fromEntries(
    SUBSCRIPTION_LOCALES.map((l) => {
      const t = p.translations.find((x) => x.locale === l);
      return [l, { subject: t?.subject ?? "", body: t?.body ?? "" }];
    }),
  ) as Record<SubscriptionLocale, PushTextInput>;

export const pushesRoutes: FastifyPluginAsync<Deps> = async (
  app,
  { db, auth, pushMailer, keys, publicOrigin },
) => {
  app.addHook("preHandler", requireUser(auth));
  app.addHook("preHandler", requirePermission("email:send"));

  const actorOf = (request: FastifyRequest) => request.currentUser!;
  const audit = (
    request: FastifyRequest,
    action: AuditAction,
    targetId: string,
    changedFields?: string[],
  ) => ({
    actorId: actorOf(request).id,
    actorLabel: actorOf(request).name,
    ip: request.ip,
    userAgent: request.headers["user-agent"],
    action,
    targetType: "push" as const,
    targetId,
    changedFields,
  });

  const load = (id: string) => db.push.findUnique({ where: { id }, include: { translations: true } });
  async function found(request: FastifyRequest, reply: FastifyReply) {
    const push = await load((request.params as { id: string }).id);
    if (!push) void sendError(reply, 404, "NOT_FOUND");
    return push;
  }

  /** Body checks shared by saving and sending; sends the error and returns false on failure. */
  function bodiesOk(reply: FastifyReply, t: Record<SubscriptionLocale, PushTextInput>) {
    for (const l of SUBSCRIPTION_LOCALES) {
      const problem = checkBody(t[l].body);
      if (problem) {
        void reply.code(400).send({
          error: { code: "INVALID_BODY", message: `body.${l} line ${problem.line}`, locale: l, ...problem },
        });
        return false;
      }
    }
    return true;
  }

  async function stats(pushId: string) {
    const rows = await db.pushDelivery.groupBy({ by: ["status"], where: { pushId }, _count: { _all: true } });
    const count = (s: string) => rows.find((r) => r.status === s)?._count._all ?? 0;
    return {
      queued: count("queued"),
      sent: count("sent") + count("bounced") + count("complained"),
      failed: count("failed"),
      skipped: count("skipped"),
      bounced: count("bounced"),
      complained: count("complained"),
    };
  }

  const detail = async (p: PushWithText) => ({
    id: p.id,
    status: p.status,
    version: p.version,
    translations: textOf(p),
    missing: missingPushFields(textOf(p)),
    sentAt: p.sentAt,
    recipientCount: p.recipientCount,
    unsubscribeCount: p.unsubscribeCount,
    stats: p.status === "draft" ? null : await stats(p.id),
    updatedAt: p.updatedAt,
  });

  async function subscriberCounts() {
    const rows = await db.subscriber.groupBy({
      by: ["locale"],
      where: { status: "confirmed" },
      _count: { _all: true },
    });
    const byLocale = Object.fromEntries(SUBSCRIPTION_LOCALES.map((l) => [l, 0])) as Record<
      SubscriptionLocale,
      number
    >;
    for (const r of rows) if (r.locale in byLocale) byLocale[r.locale as SubscriptionLocale] = r._count._all;
    return { total: Object.values(byLocale).reduce((a, b) => a + b, 0), byLocale };
  }

  app.get("/api/admin/pushes/stats", async () => subscriberCounts());

  app.get("/api/admin/pushes", async (request, reply) => {
    const q = parse(reply, listPushesQuery, request.query);
    if (!q) return;
    const [total, rows] = await Promise.all([
      db.push.count(),
      db.push.findMany({
        orderBy: { id: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          translations: { select: { locale: true, subject: true } },
          sentBy: { select: { id: true, name: true } },
        },
      }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((p) => ({
        id: p.id,
        status: p.status,
        subjects: Object.fromEntries(p.translations.map((t) => [t.locale, t.subject])),
        sentAt: p.sentAt,
        sentBy: p.sentBy,
        recipientCount: p.recipientCount,
        createdAt: p.createdAt,
      })),
    };
  });

  app.post("/api/admin/pushes", async (request, reply) => {
    const input = parse(reply, pushFieldsSchema, request.body);
    if (!input || !bodiesOk(reply, input.translations)) return;
    const id = newId();
    const actor = actorOf(request);
    await db.$transaction(async (tx) => {
      await tx.push.create({ data: { id, createdById: actor.id, updatedById: actor.id } });
      await tx.pushTranslation.createMany({
        data: SUBSCRIPTION_LOCALES.map((l) => ({
          id: newId(),
          pushId: id,
          locale: l,
          ...input.translations[l],
        })),
      });
      await writeAudit(tx, audit(request, "push.created", id));
    });
    return reply.code(201).send(await detail((await load(id))!));
  });

  app.get("/api/admin/pushes/:id", async (request, reply) => {
    const push = await found(request, reply);
    if (push) return detail(push);
  });

  app.put("/api/admin/pushes/:id", async (request, reply) => {
    const push = await found(request, reply);
    if (!push) return;
    if (push.status !== "draft") return sendError(reply, 409, "INVALID_STATE");
    const input = parse(reply, savePushSchema, request.body);
    if (!input || !bodiesOk(reply, input.translations)) return;
    const before = textOf(push);
    const changed = SUBSCRIPTION_LOCALES.flatMap((l) =>
      (["subject", "body"] as const)
        .filter((f) => before[l][f] !== input.translations[l][f])
        .map((f) => `${f}.${l}`),
    );
    const { count } = await db.$transaction(async (tx) => {
      const result = await tx.push.updateMany({
        where: { id: push.id, version: input.version },
        data: { version: { increment: 1 }, updatedById: actorOf(request).id },
      });
      if (result.count === 0) return result;
      for (const l of SUBSCRIPTION_LOCALES) {
        await tx.pushTranslation.upsert({
          where: { pushId_locale: { pushId: push.id, locale: l } },
          create: { id: newId(), pushId: push.id, locale: l, ...input.translations[l] },
          update: input.translations[l],
        });
      }
      if (changed.length) await writeAudit(tx, audit(request, "push.updated", push.id, changed));
      return result;
    });
    if (count === 0) return sendError(reply, 409, "EVENT_CONFLICT");
    return detail((await load(push.id))!);
  });

  app.delete("/api/admin/pushes/:id", async (request, reply) => {
    const push = await found(request, reply);
    if (!push) return;
    if (push.status !== "draft") return sendError(reply, 409, "INVALID_STATE");
    await db.$transaction(async (tx) => {
      await tx.push.delete({ where: { id: push.id } });
      await writeAudit(tx, audit(request, "push.deleted", push.id));
    });
    return { ok: true };
  });

  /** The email as subscribers will see it, for the preview in the editor (unsaved text allowed). */
  app.post("/api/admin/pushes/preview", async (request, reply) => {
    const input = parse(reply, previewPushSchema, request.body);
    if (!input) return;
    const links = {
      unsubscribeUrl: `${publicOrigin}/${input.locale === "zh-Hans" ? "zh-hans" : "en"}/unsubscribe`,
      oneClickUrl: `${publicOrigin}/api/public/subscription/unsubscribe/one-click`,
      contactUrl: `${publicOrigin}/${input.locale === "zh-Hans" ? "zh-hans" : "en"}/contact`,
    };
    const mail = renderPushEmail({
      locale: input.locale,
      subject: input.subject,
      body: input.body,
      ...links,
    });
    return { html: mail.html };
  });

  app.post("/api/admin/pushes/:id/test", async (request, reply) => {
    const push = await found(request, reply);
    if (!push) return;
    const input = parse(reply, testPushSchema, request.body);
    if (!input) return;
    const t = textOf(push)[input.locale];
    if (!t.subject.trim() || !t.body.trim()) {
      return reply.code(400).send({
        error: { code: "INCOMPLETE", message: "incomplete", fields: missingPushFields(textOf(push)) },
      });
    }
    // Links in a test point to a made-up subscriber, so unsubscribing from a test does nothing.
    const links = pushLinks(publicOrigin, keys, "00000000-0000-7000-8000-000000000000", null, input.locale);
    await pushMailer({
      to: actorOf(request).email,
      ...renderPushEmail({ locale: input.locale, subject: t.subject, body: t.body, ...links, test: true }),
    });
    await writeAudit(db, audit(request, "push.test_sent", push.id));
    return { ok: true, to: actorOf(request).email };
  });

  app.post("/api/admin/pushes/:id/send", async (request, reply) => {
    const push = await found(request, reply);
    if (!push) return;
    const input = parse(reply, sendPushSchema, request.body);
    if (!input) return;
    if (push.status !== "draft") return sendError(reply, 409, "INVALID_STATE");
    const missing = missingPushFields(textOf(push));
    if (missing.length)
      return reply.code(400).send({ error: { code: "INCOMPLETE", message: "incomplete", fields: missing } });
    if (!bodiesOk(reply, textOf(push))) return;

    const result = await db.$transaction(async (tx) => {
      const claimed = await tx.push.updateMany({
        where: { id: push.id, version: input.version, status: "draft" },
        data: {
          status: "sending",
          version: { increment: 1 },
          sentById: actorOf(request).id,
          sentAt: new Date(),
        },
      });
      if (claimed.count === 0) return null;
      // Everyone confirmed at this moment (PRD-0007 §4.4).
      const subscribers = await tx.subscriber.findMany({
        where: { status: "confirmed" },
        select: { id: true, locale: true },
      });
      await tx.pushDelivery.createMany({
        data: subscribers.map((s) => ({
          id: newId(),
          pushId: push.id,
          subscriberId: s.id,
          locale: s.locale === "zh-Hans" ? "zh-Hans" : "en",
        })),
      });
      await tx.push.update({ where: { id: push.id }, data: { recipientCount: subscribers.length } });
      await enqueueJob(tx, "push.send", { pushId: push.id });
      await writeAudit(tx, audit(request, "push.sent", push.id));
      return subscribers.length;
    });
    if (result === null) return sendError(reply, 409, "EVENT_CONFLICT");
    return detail((await load(push.id))!);
  });
};
