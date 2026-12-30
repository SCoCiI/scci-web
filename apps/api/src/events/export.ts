import type { Event, EventTranslation } from "../generated/prisma/client.js";

/**
 * A published event as JSON, the starting point of a custom past-event page (SPEC-0004 §12,
 * PRD-0005 §7.3). Only what visitors can already see; no internal fields or account data.
 * `apps/web/src/lib/event-scaffold.ts` reads this shape; keep the two in step.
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
  /** `url` is where event:scaffold downloads it from. */
  poster: { key: string; url: string; width: number; height: number } | null;
  translations: Record<
    string,
    { title: string; place: string; summary: string; body: string; posterAlt: string }
  >;
}

/** Drafts and events under review were never public, so there is nothing to build a page from. */
export const canExport = (e: Pick<Event, "status">) => e.status === "published" || e.status === "unpublished";

export function exportEvent(
  e: Event & { translations: EventTranslation[] },
  mediaBaseUrl: string,
): ExportedEvent {
  return {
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
        ? {
            key: e.posterKey,
            url: `${mediaBaseUrl}/${e.posterKey}`,
            width: e.posterWidth,
            height: e.posterHeight,
          }
        : null,
    translations: Object.fromEntries(
      [...e.translations]
        .sort((a, b) => a.locale.localeCompare(b.locale))
        .map((t) => [
          t.locale,
          { title: t.title, place: t.place, summary: t.summary, body: t.body, posterAlt: t.posterAlt },
        ]),
    ),
  };
}
