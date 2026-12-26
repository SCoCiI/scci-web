import "server-only";
import { DEFAULT_LOCALE, getLocaleInfo, type EventTranslationFields, type PublicLocale } from "@scci/shared";

/**
 * Events published in the back office, read from the API's public endpoints
 * (ADR-0002 §10, SPEC-0004 §7.2, §9.1). Responses go into the Next.js data cache under the
 * `events` tag: the API invalidates it after a change, and it expires every hour regardless
 * (which also moves ended events to the past list). Pages call `connection()` first so nothing is
 * fetched at build time, when there is no API.
 */

export interface PublicEvent {
  id: string;
  slug: string;
  startsAt: string;
  endsAt: string | null;
  effectiveEndsAt: string;
  ended: boolean;
  showInPast: boolean;
  city: string | null;
  address: string | null;
  mapUrl: string | null;
  registrationUrl: string | null;
  poster: { url: string; width: number; height: number } | null;
  translations: Partial<Record<PublicLocale, EventTranslationFields>>;
}

export const EVENTS_TAG = "events";
const REVALIDATE_SECONDS = 3600;

const apiUrl = () => process.env.API_INTERNAL_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${apiUrl()}${path}`, {
      next: { revalidate: REVALIDATE_SECONDS, tags: [EVENTS_TAG] },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (error) {
    console.warn(`events API ${path}: ${(error as Error).message}`);
    throw error;
  }
}

/** Published events that have not ended, soonest first. Null when the API is unreachable. */
export async function getUpcomingEvents(): Promise<PublicEvent[] | null> {
  try {
    return (await get<{ items: PublicEvent[] }>("/api/public/events/upcoming"))?.items ?? [];
  } catch {
    return null;
  }
}

/** Ended events shown in the past list. Empty when the API is unreachable (the list still has the repository's events). */
export async function getPastDbEvents(): Promise<PublicEvent[]> {
  try {
    return (await get<{ items: PublicEvent[] }>("/api/public/events/past"))?.items ?? [];
  } catch {
    return [];
  }
}

/** One published event by path, or null. Throws when the API is unreachable. */
export function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return Promise.resolve(null);
  return get<PublicEvent>(`/api/public/events/${slug}`);
}

/**
 * The text in the page language, or English when that version does not exist
 * (PRD-0005 §3.3, ADR-0003 §10).
 */
export function textFor(event: PublicEvent, locale: string) {
  const own = event.translations[locale as PublicLocale];
  const lang = own ? (locale as PublicLocale) : DEFAULT_LOCALE;
  const text = own ?? event.translations[DEFAULT_LOCALE]!;
  return { text, lang, dir: getLocaleInfo(lang)?.dir ?? "ltr", fallback: !own };
}
