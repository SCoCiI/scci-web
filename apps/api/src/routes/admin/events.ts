import {
  createEventSchema,
  dublinDate,
  effectiveEndsAt,
  eventSlug,
  eventVersionSchema,
  EVENT_LIMITS,
  eventVisibilitySchema,
  hasPermission,
  listEventsQuery,
  missingEventFields,
  RESERVED_EVENT_SLUGS,
  saveEventSchema,
  suggestEventSlug,
  type EventFieldsInput,
  type EventStatus,
  type EventTab,
  type EventTranslationFields,
  type Permission,
  type PublicLocale,
} from "@scci/shared";
import multipart from "@fastify/multipart";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { randomBytes } from "node:crypto";
import type { Auth } from "../../auth/auth.js";
import { requirePermission, requireUser, type CurrentUser } from "../../auth/session.js";
import { writeAudit, type AuditAction } from "../../audit/audit.js";
import { canExport, exportEvent } from "../../events/export.js";
import { checkBody } from "../../events/markdown.js";
import { POSTER_MAX_BYTES, PosterError, processPoster } from "../../events/poster.js";
import type { Revalidate } from "../../events/revalidate.js";
import type { MediaStore } from "../../media/store.js";
import { Prisma, type Event, type EventTranslation } from "../../generated/prisma/client.js";
import type { Db } from "../../lib/db.js";
import { newId } from "../../lib/id.js";
import { parse, sendError } from "./http.js";

/** Upcoming events, A3 (PRD-0005 §2, §4, §5; SPEC-0004 §6, §7.1). */

interface Deps {
  db: Db;
  auth: Auth;
  revalidate: Revalidate;
  media: MediaStore;
  /** Public address of stored images, e.g. https://media.scci.ie */
  mediaBaseUrl: string;
}

const POSTER_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type EventWithTranslations = Event & { translations: EventTranslation[] };

const isEnded = (e: Pick<Event, "status" | "effectiveEndsAt">, now = new Date()) =>
  e.status === "published" && e.effectiveEndsAt <= now;

const translationMap = (rows: EventTranslation[]) =>
  Object.fromEntries(
    rows.map((t) => [
      t.locale,
      { title: t.title, place: t.place, summary: t.summary, body: t.body, posterAlt: t.posterAlt },
    ]),
  ) as Partial<Record<PublicLocale, EventTranslationFields>>;

const missingOf = (e: EventWithTranslations) =>
  missingEventFields({
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    city: e.city,
    hasPoster: Boolean(e.posterKey),
    translations: translationMap(e.translations),
  });

/** Field names that differ, e.g. ["startsAt", "title.en", "translations.ja"] (never values). */
function changedFields(before: EventWithTranslations, after: EventWithTranslations): string[] {
  const changed: string[] = [];
  const time = (d: Date | null) => d?.getTime() ?? null;
  if (time(before.startsAt) !== time(after.startsAt)) changed.push("startsAt");
  if (time(before.endsAt) !== time(after.endsAt)) changed.push("endsAt");
  for (const f of ["city", "address", "mapUrl", "registrationUrl", "slug"] as const) {
    if (before[f] !== after[f]) changed.push(f);
  }
  const a = translationMap(before.translations);
  const b = translationMap(after.translations);
  for (const locale of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<PublicLocale>) {
    const x = a[locale];
    const y = b[locale];
    if (!x || !y) {
      changed.push(`translations.${locale}`);
      continue;
    }
    for (const f of ["title", "place", "summary", "body", "posterAlt"] as const) {
      if (x[f] !== y[f]) changed.push(`${f}.${locale}`);
    }
  }
  return changed;
}

/** Permission needed to edit an event in this status (SPEC-0004 §6.1). */
const editPermission = (status: EventStatus): Permission =>
  status === "draft" ? "event:manage" : "event:publish";

type Transition = {
  from: EventStatus[];
  to: EventStatus;
  action: AuditAction;
  /** Who may do it; `creator` also lets the author withdraw their own submission. */
  permission: Permission | "creator";
  complete?: boolean;
  /** Changes what the public sees. */
  public?: boolean;
};

const TRANSITIONS: Record<string, Transition> = {
  submit: {
    from: ["draft"],
    to: "pending",
    action: "event.submitted",
    permission: "event:manage",
    complete: true,
  },
  withdraw: { from: ["pending"], to: "draft", action: "event.withdrawn", permission: "creator" },
  reject: { from: ["pending"], to: "draft", action: "event.rejected", permission: "event:publish" },
  publish: {
    from: ["draft", "pending"],
    to: "published",
    action: "event.published",
    permission: "event:publish",
    complete: true,
    public: true,
  },
  unpublish: {
    from: ["published"],
    to: "unpublished",
    action: "event.unpublished",
    permission: "event:publish",
    public: true,
  },
  republish: {
    from: ["unpublished"],
    to: "published",
    action: "event.republished",
    permission: "event:publish",
    complete: true,
    public: true,
  },
};

class ConflictError extends Error {}

export const eventsRoutes: FastifyPluginAsync<Deps> = async (
  app,
  { db, auth, revalidate, media, mediaBaseUrl },
) => {
  app.addHook("preHandler", requireUser(auth));
  app.addHook("preHandler", requirePermission("event:manage"));

  const actorOf = (request: FastifyRequest) => request.currentUser!;
  const can = (actor: CurrentUser, p: Permission) => hasPermission(actor.role, p);
  const auditBase = (request: FastifyRequest) => ({
    actorId: actorOf(request).id,
    actorLabel: actorOf(request).name,
    ip: request.ip,
    userAgent: request.headers["user-agent"],
    targetType: "event" as const,
  });

  const load = (id: string) =>
    db.event.findUnique({ where: { id }, include: { translations: { orderBy: { locale: "asc" } } } });

  async function found(request: FastifyRequest, reply: FastifyReply) {
    const event = await load((request.params as { id: string }).id);
    if (!event) void sendError(reply, 404, "NOT_FOUND");
    return event;
  }

  /** Path and body checks shared by create and save. Sends the error and returns null on failure. */
  function prepare(reply: FastifyReply, input: EventFieldsInput, current?: Event, generated = false) {
    let slug: string;
    if (current?.publishedAt) {
      slug = current.slug; // locked once published (SPEC-0004 §4.4)
    } else {
      const date = dublinDate(input.startsAt);
      const wanted =
        input.slug ||
        suggestEventSlug(date, input.translations.en?.title ?? "", () =>
          randomBytes(4).toString("hex").slice(0, 6),
        );
      const built = eventSlug(date, wanted);
      if (!built) {
        void sendError(reply, 400, "INVALID_SLUG");
        return null;
      }
      if (!generated && RESERVED_EVENT_SLUGS.includes(built)) {
        void sendError(reply, 409, "SLUG_TAKEN");
        return null;
      }
      slug = built;
    }
    if (input.endsAt && input.endsAt <= input.startsAt) {
      void sendError(reply, 400, "VALIDATION_FAILED", "endsAt");
      return null;
    }
    for (const [locale, t] of Object.entries(input.translations)) {
      const problem = t && checkBody(t.body);
      if (problem) {
        void reply.code(400).send({
          error: { code: "INVALID_BODY", message: `body.${locale} line ${problem.line}`, locale, ...problem },
        });
        return null;
      }
    }
    return {
      slug,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      effectiveEndsAt: effectiveEndsAt(input.startsAt, input.endsAt),
      city: input.city,
      address: input.address,
      mapUrl: input.mapUrl,
      registrationUrl: input.registrationUrl,
    };
  }

  const translationRows = (eventId: string, input: EventFieldsInput) =>
    Object.entries(input.translations).map(([locale, t]) => ({
      id: newId(),
      eventId,
      locale,
      title: t!.title,
      place: t!.place,
      summary: t!.summary,
      body: t!.body,
      posterAlt: t!.posterAlt,
    }));

  const isSlugConflict = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

  /**
   * Applies `data` only if the version still matches (SPEC-0004 §6.3), then writes the audit
   * record in the same transaction. Throws ConflictError when someone else saved first.
   */
  async function guardedUpdate(
    request: FastifyRequest,
    event: Event,
    version: number,
    data: Prisma.EventUncheckedUpdateManyInput,
    action: AuditAction,
    extra?: (tx: Prisma.TransactionClient) => Promise<string[] | undefined>,
  ) {
    await db.$transaction(async (tx) => {
      const { count } = await tx.event.updateMany({
        where: { id: event.id, version },
        data: { ...data, updatedById: actorOf(request).id, version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictError();
      const changed = extra ? await extra(tx) : undefined;
      if (changed && changed.length === 0 && action === "event.updated") return;
      await writeAudit(tx, { ...auditBase(request), action, targetId: event.id, changedFields: changed });
    });
  }

  const conflict = (reply: FastifyReply) => sendError(reply, 409, "EVENT_CONFLICT");

  // ── Reading ──────────────────────────────────────────────────────────────────────

  const TAB_QUERY: Record<
    EventTab,
    { where: () => Prisma.EventWhereInput; orderBy: Prisma.EventOrderByWithRelationInput }
  > = {
    upcoming: {
      where: () => ({ status: "published", effectiveEndsAt: { gt: new Date() } }),
      orderBy: { startsAt: "asc" },
    },
    pending: { where: () => ({ status: "pending" }), orderBy: { startsAt: "asc" } },
    draft: { where: () => ({ status: "draft" }), orderBy: { startsAt: "asc" } },
    unpublished: { where: () => ({ status: "unpublished" }), orderBy: { startsAt: "desc" } },
    ended: {
      where: () => ({ status: "published", effectiveEndsAt: { lte: new Date() } }),
      orderBy: { startsAt: "desc" },
    },
  };

  app.get("/api/admin/events", async (request, reply) => {
    const q = parse(reply, listEventsQuery, request.query);
    if (!q) return;
    const { where, orderBy } = TAB_QUERY[q.tab];
    const [total, rows] = await Promise.all([
      db.event.count({ where: where() }),
      db.event.findMany({
        where: where(),
        orderBy: [orderBy, { id: "asc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          translations: { select: { locale: true, title: true, place: true } },
          updatedBy: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((e) => ({
        id: e.id,
        slug: e.slug,
        status: e.status,
        ended: isEnded(e),
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        city: e.city,
        showInPast: e.showInPast,
        hasPoster: Boolean(e.posterKey),
        locales: e.translations.map((t) => t.locale).sort(),
        translations: Object.fromEntries(
          e.translations.map((t) => [t.locale, { title: t.title, place: t.place }]),
        ),
        createdBy: e.createdBy,
        updatedBy: e.updatedBy,
        updatedAt: e.updatedAt,
      })),
    };
  });

  app.get(
    "/api/admin/events/pending-count",
    { preHandler: requirePermission("event:publish") },
    async () => ({ count: await db.event.count({ where: { status: "pending" } }) }),
  );

  const detail = (e: EventWithTranslations) => ({
    id: e.id,
    slug: e.slug,
    slugLocked: Boolean(e.publishedAt),
    status: e.status,
    ended: isEnded(e),
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    city: e.city,
    address: e.address,
    mapUrl: e.mapUrl,
    registrationUrl: e.registrationUrl,
    poster: e.posterKey
      ? {
          key: e.posterKey,
          url: `${mediaBaseUrl}/${e.posterKey}`,
          width: e.posterWidth,
          height: e.posterHeight,
        }
      : null,
    showInPast: e.showInPast,
    version: e.version,
    createdById: e.createdById,
    publishedAt: e.publishedAt,
    updatedAt: e.updatedAt,
    translations: translationMap(e.translations),
    missing: missingOf(e),
  });

  app.get("/api/admin/events/:id", async (request, reply) => {
    const event = await found(request, reply);
    if (!event) return;
    return detail(event);
  });

  /**
   * Downloads the event as JSON for a custom past-event page (SPEC-0004 §12): an Admin hands the
   * file to the developer, who runs `pnpm --filter @scci/web event:scaffold <file>`.
   */
  app.get(
    "/api/admin/events/:id/export",
    { preHandler: requirePermission("event:publish") },
    async (request, reply) => {
      const event = await found(request, reply);
      if (!event) return;
      if (!canExport(event)) return sendError(reply, 409, "INVALID_STATE");
      await writeAudit(db, { ...auditBase(request), action: "event.exported", targetId: event.id });
      return reply
        .header("content-type", "application/json; charset=utf-8")
        .header("content-disposition", `attachment; filename="${event.slug}.json"`)
        .header("cache-control", "no-store")
        .send(`${JSON.stringify(exportEvent(event, mediaBaseUrl), null, 2)}\n`);
    },
  );

  // ── Writing ──────────────────────────────────────────────────────────────────────

  /**
   * A generated path may already be in use (same date and title): add -2, -3 … rather than
   * blocking the author. A path the author typed is never changed.
   */
  async function freeSlug(slug: string): Promise<string> {
    const taken = async (s: string) =>
      RESERVED_EVENT_SLUGS.includes(s) || (await db.event.count({ where: { slug: s } })) > 0;
    if (!(await taken(slug))) return slug;
    for (let n = 2; n < 100; n++) {
      const suffix = `-${n}`;
      const candidate = `${slug.slice(0, EVENT_LIMITS.slug - suffix.length).replace(/-+$/, "")}${suffix}`;
      if (!(await taken(candidate))) return candidate;
    }
    return slug;
  }

  app.post("/api/admin/events", async (request, reply) => {
    const input = parse(reply, createEventSchema, request.body);
    if (!input) return;
    const generated = !input.slug;
    const fields = prepare(reply, input, undefined, generated);
    if (!fields) return;
    if (generated) fields.slug = await freeSlug(fields.slug);
    const id = newId();
    const actor = actorOf(request);
    try {
      await db.$transaction(async (tx) => {
        await tx.event.create({
          data: { id, ...fields, status: "draft", createdById: actor.id, updatedById: actor.id },
        });
        await tx.eventTranslation.createMany({ data: translationRows(id, input) });
        await writeAudit(tx, { ...auditBase(request), action: "event.created", targetId: id });
      });
    } catch (error) {
      if (isSlugConflict(error)) return sendError(reply, 409, "SLUG_TAKEN");
      throw error;
    }
    return reply.code(201).send(detail((await load(id))!));
  });

  app.put("/api/admin/events/:id", async (request, reply) => {
    const event = await found(request, reply);
    if (!event) return;
    if (!can(actorOf(request), editPermission(event.status))) return sendError(reply, 403, "FORBIDDEN");
    const input = parse(reply, saveEventSchema, request.body);
    if (!input) return;
    const fields = prepare(reply, input, event);
    if (!fields) return;

    // Anything beyond a draft must stay complete (SPEC-0004 §6.1).
    if (event.status !== "draft") {
      const missing = missingEventFields({
        ...fields,
        hasPoster: Boolean(event.posterKey),
        translations: input.translations,
      });
      if (missing.length)
        return reply
          .code(400)
          .send({ error: { code: "INCOMPLETE", message: "incomplete", fields: missing } });
    }

    try {
      await guardedUpdate(request, event, input.version, fields, "event.updated", async (tx) => {
        const locales = Object.keys(input.translations);
        await tx.eventTranslation.deleteMany({ where: { eventId: event.id, locale: { notIn: locales } } });
        for (const row of translationRows(event.id, input)) {
          const { eventId, locale } = row;
          const { title, place, summary, body, posterAlt } = row;
          const values = { title, place, summary, body, posterAlt };
          await tx.eventTranslation.upsert({
            where: { eventId_locale: { eventId, locale } },
            create: row,
            update: values,
          });
        }
        const after = await tx.event.findUniqueOrThrow({
          where: { id: event.id },
          include: { translations: true },
        });
        return changedFields(event, after);
      });
    } catch (error) {
      if (error instanceof ConflictError) return conflict(reply);
      if (isSlugConflict(error)) return sendError(reply, 409, "SLUG_TAKEN");
      throw error;
    }
    if (event.status === "published") await revalidate();
    return detail((await load(event.id))!);
  });

  for (const [name, t] of Object.entries(TRANSITIONS)) {
    app.post(`/api/admin/events/:id/${name}`, async (request, reply) => {
      const event = await found(request, reply);
      if (!event) return;
      const actor = actorOf(request);
      const allowed =
        t.permission === "creator"
          ? event.createdById === actor.id || can(actor, "event:publish")
          : can(actor, t.permission);
      if (!allowed) return sendError(reply, 403, "FORBIDDEN");
      const body = parse(reply, eventVersionSchema, request.body);
      if (!body) return;
      if (!t.from.includes(event.status)) return sendError(reply, 409, "INVALID_STATE");
      if (t.complete) {
        const missing = missingOf(event);
        if (missing.length)
          return reply
            .code(400)
            .send({ error: { code: "INCOMPLETE", message: "incomplete", fields: missing } });
      }
      const data: Prisma.EventUncheckedUpdateManyInput = { status: t.to };
      if (t.to === "published" && !event.publishedAt) {
        Object.assign(data, { publishedAt: new Date(), publishedById: actor.id });
      }
      try {
        await guardedUpdate(request, event, body.version, data, t.action);
      } catch (error) {
        if (error instanceof ConflictError) return conflict(reply);
        throw error;
      }
      if (t.public) await revalidate();
      return detail((await load(event.id))!);
    });
  }

  app.patch(
    "/api/admin/events/:id/visibility",
    { preHandler: requirePermission("event:publish") },
    async (request, reply) => {
      const event = await found(request, reply);
      if (!event) return;
      const body = parse(reply, eventVisibilitySchema, request.body);
      if (!body) return;
      if (!isEnded(event)) return sendError(reply, 409, "INVALID_STATE");
      try {
        await guardedUpdate(
          request,
          event,
          body.version,
          { showInPast: body.showInPast },
          "event.visibility_changed",
          async () => ["showInPast"],
        );
      } catch (error) {
        if (error instanceof ConflictError) return conflict(reply);
        throw error;
      }
      await revalidate();
      return detail((await load(event.id))!);
    },
  );

  app.delete("/api/admin/events/:id", async (request, reply) => {
    const event = await found(request, reply);
    if (!event) return;
    if (event.status !== "draft" || event.publishedAt) return sendError(reply, 409, "INVALID_STATE");
    await db.$transaction(async (tx) => {
      await tx.event.delete({ where: { id: event.id } });
      await writeAudit(tx, { ...auditBase(request), action: "event.deleted", targetId: event.id });
    });
    if (event.posterKey) await removeObject(request, event.posterKey);
    return { ok: true };
  });

  // ── Poster (SPEC-0004 §10) ───────────────────────────────────────────────────────

  await app.register(multipart, { limits: { fileSize: POSTER_MAX_BYTES, files: 1, fields: 0, parts: 1 } });

  /** Deleting an old file is best effort: a leftover object only costs a little storage. */
  async function removeObject(request: FastifyRequest, key: string) {
    try {
      await media.delete(key);
    } catch (error) {
      request.log.warn({ key, err: (error as Error).message }, "could not delete media object");
    }
  }

  /**
   * Sets or clears the poster. Does not change `version`: the poster is saved on its own, so an
   * editor with unsaved text can keep working without a conflict.
   */
  async function setPoster(
    request: FastifyRequest,
    event: Event,
    poster: { key: string; width: number; height: number } | null,
  ) {
    await db.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: event.id },
        data: {
          posterKey: poster?.key ?? null,
          posterWidth: poster?.width ?? null,
          posterHeight: poster?.height ?? null,
          updatedById: actorOf(request).id,
        },
      });
      await writeAudit(tx, {
        ...auditBase(request),
        action: poster ? "event.poster_changed" : "event.poster_removed",
        targetId: event.id,
      });
    });
    if (event.posterKey) await removeObject(request, event.posterKey);
    if (event.status === "published") await revalidate();
  }

  app.put("/api/admin/events/:id/poster", async (request, reply) => {
    const event = await found(request, reply);
    if (!event) return;
    if (!can(actorOf(request), editPermission(event.status))) return sendError(reply, 403, "FORBIDDEN");
    const file = await request.file().catch(() => undefined);
    if (!file) return sendError(reply, 400, "NO_FILE");
    if (!POSTER_TYPES.has(file.mimetype)) return sendError(reply, 400, "UNSUPPORTED_IMAGE");
    let input: Buffer;
    try {
      input = await file.toBuffer();
    } catch (error) {
      if ((error as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
        return sendError(reply, 413, "IMAGE_TOO_LARGE");
      }
      throw error;
    }
    let processed;
    try {
      processed = await processPoster(input);
    } catch (error) {
      if (error instanceof PosterError) return sendError(reply, 400, "UNSUPPORTED_IMAGE");
      throw error;
    }
    const key = `events/posters/${newId()}.webp`;
    await media.put(key, processed.data, "image/webp");
    try {
      await setPoster(request, event, { key, width: processed.width, height: processed.height });
    } catch (error) {
      await removeObject(request, key);
      throw error;
    }
    return detail((await load(event.id))!);
  });

  app.delete("/api/admin/events/:id/poster", async (request, reply) => {
    const event = await found(request, reply);
    if (!event) return;
    if (!can(actorOf(request), editPermission(event.status))) return sendError(reply, 403, "FORBIDDEN");
    if (!event.posterKey) return detail(event);
    await setPoster(request, event, null);
    return detail((await load(event.id))!);
  });
};
