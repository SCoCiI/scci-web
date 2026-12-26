import {
  fromDublinLocal,
  toDublinLocal,
  type EventCity,
  type EventStatus,
  type EventTranslationFields,
  type PublicLocale,
} from "@scci/shared";

/** Shapes of the events API (SPEC-0004 §7.1) and the editor's form state. */

export interface EventDetail {
  id: string;
  slug: string;
  slugLocked: boolean;
  status: EventStatus;
  ended: boolean;
  startsAt: string;
  endsAt: string | null;
  city: EventCity | null;
  address: string | null;
  mapUrl: string | null;
  registrationUrl: string | null;
  poster: { key: string; url: string; width: number; height: number } | null;
  showInPast: boolean;
  version: number;
  createdById: string;
  publishedAt: string | null;
  updatedAt: string;
  translations: Partial<Record<PublicLocale, EventTranslationFields>>;
  missing: string[];
}

export interface EventForm {
  /** Irish wall-clock time, YYYY-MM-DDTHH:mm (for datetime-local inputs). */
  startsAt: string;
  endsAt: string;
  city: string;
  address: string;
  mapUrl: string;
  registrationUrl: string;
  slug: string;
  translations: Partial<Record<PublicLocale, EventTranslationFields>>;
}

export const emptyTranslation = (): EventTranslationFields => ({
  title: "",
  place: "",
  summary: "",
  body: "",
  posterAlt: "",
});

export function formFromDetail(e: EventDetail): EventForm {
  return {
    startsAt: toDublinLocal(new Date(e.startsAt)),
    endsAt: e.endsAt ? toDublinLocal(new Date(e.endsAt)) : "",
    city: e.city ?? "",
    address: e.address ?? "",
    mapUrl: e.mapUrl ?? "",
    registrationUrl: e.registrationUrl ?? "",
    slug: e.slug,
    translations: e.translations,
  };
}

/** Request body for create and save. */
export function payloadFromForm(f: EventForm) {
  return {
    startsAt: fromDublinLocal(f.startsAt).toISOString(),
    endsAt: f.endsAt ? fromDublinLocal(f.endsAt).toISOString() : null,
    city: f.city || null,
    address: f.address,
    mapUrl: f.mapUrl,
    registrationUrl: f.registrationUrl,
    slug: f.slug,
    translations: f.translations,
  };
}
