import type { FastifyPluginAsync } from "fastify";
import type { Event, EventTranslation } from "../../generated/prisma/client.js";
import type { Db } from "../../lib/db.js";
import { Limiter } from "../../lib/limiter.js";
import { sendError } from "../admin/http.js";

/**
 * Read-only event data for the public site (SPEC-0004 §7.2). Next.js calls these when it
 * regenerates pages; visitors normally never reach them directly (ADR-0002 §10).
 */

const PER_MINUTE = 120;

const publicEvent = (e: Event & { translations: EventTranslation[] }, now: Date, mediaBaseUrl?: string) => ({
  id: e.id,
  slug: e.slug,
  startsAt: e.startsAt,
  endsAt: e.endsAt,
  effectiveEndsAt: e.effectiveEndsAt,
  ended: e.effectiveEndsAt <= now,
  showInPast: e.showInPast,
  city: e.city,
  address: e.address,
  mapUrl: e.mapUrl,
  registrationUrl: e.registrationUrl,
  poster:
    e.posterKey && mediaBaseUrl
      ? { url: `${mediaBaseUrl}/${e.posterKey}`, width: e.posterWidth, height: e.posterHeight }
      : null,
  translations: Object.fromEntries(
    e.translations.map((t) => [
      t.locale,
      { title: t.title, place: t.place, summary: t.summary, body: t.body, posterAlt: t.posterAlt },
    ]),
  ),
});

export const publicEventsRoutes: FastifyPluginAsync<{ db: Db; mediaBaseUrl?: string }> = async (
  app,
  { db, mediaBaseUrl },
) => {
  const limiter = new Limiter();
  app.addHook("onRequest", async (request, reply) => {
    const wait = limiter.hit(`public:${request.ip}`, PER_MINUTE, 60);
    if (wait)
      return reply
        .header("retry-after", wait)
        .code(429)
        .send({ error: { code: "RATE_LIMITED", message: "too many requests" } });
  });

  const include = { translations: true } as const;

  app.get("/api/public/events/upcoming", async () => {
    const now = new Date();
    const rows = await db.event.findMany({
      where: { status: "published", effectiveEndsAt: { gt: now } },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      include,
    });
    return { items: rows.map((e) => publicEvent(e, now, mediaBaseUrl)) };
  });

  app.get("/api/public/events/past", async () => {
    const now = new Date();
    const rows = await db.event.findMany({
      where: { status: "published", effectiveEndsAt: { lte: now }, showInPast: true },
      orderBy: [{ startsAt: "desc" }, { id: "asc" }],
      include,
    });
    return { items: rows.map((e) => publicEvent(e, now, mediaBaseUrl)) };
  });

  app.get("/api/public/events/:slug", async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const event = await db.event.findFirst({ where: { slug, status: "published" }, include });
    if (!event) return sendError(reply, 404, "NOT_FOUND");
    return publicEvent(event, new Date(), mediaBaseUrl);
  });
};
