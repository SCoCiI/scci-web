import type { Db } from "../lib/db.js";

/**
 * A published event as JSON, the starting point of a custom past-event page (SPEC-0004 §12,
 * PRD-0005 §7.3). Only what visitors can already see; no internal fields or account data.
 * `apps/web/scripts/event-scaffold.mjs` reads this shape; keep the two in step.
 */
export interface ExportedEvent {
  format: "scci-event/1";
  slug: string;
  startsAt: string;
  endsAt: string | null;
  city: string | null;
  address: string | null;
  mapUrl: string | null;
  registrationUrl: string | null;
  /** Object name in the media store; the public URL is `MEDIA_PUBLIC_BASE_URL/key`. */
  poster: { key: string; width: number; height: number } | null;
  translations: Record<
    string,
    { title: string; place: string; summary: string; body: string; posterAlt: string }
  >;
}

export type ExportResult =
  { ok: true; id: string; event: ExportedEvent } | { ok: false; reason: "not_found" | "not_published" };

export async function exportEvent(db: Db, slug: string): Promise<ExportResult> {
  const e = await db.event.findUnique({
    where: { slug },
    include: { translations: { orderBy: { locale: "asc" } } },
  });
  if (!e) return { ok: false, reason: "not_found" };
  // Drafts and events under review are not public, so there is nothing to build a page from.
  if (e.status !== "published" && e.status !== "unpublished") return { ok: false, reason: "not_published" };
  return {
    ok: true,
    id: e.id,
    event: {
      format: "scci-event/1",
      slug: e.slug,
      startsAt: e.startsAt.toISOString(),
      endsAt: e.endsAt?.toISOString() ?? null,
      city: e.city,
      address: e.address,
      mapUrl: e.mapUrl,
      registrationUrl: e.registrationUrl,
      poster:
        e.posterKey && e.posterWidth && e.posterHeight
          ? { key: e.posterKey, width: e.posterWidth, height: e.posterHeight }
          : null,
      translations: Object.fromEntries(
        e.translations.map((t) => [
          t.locale,
          { title: t.title, place: t.place, summary: t.summary, body: t.body, posterAlt: t.posterAlt },
        ]),
      ),
    },
  };
}
