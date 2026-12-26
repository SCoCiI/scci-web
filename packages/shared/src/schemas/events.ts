import { z } from "zod";
import { EVENT_CITIES, EVENT_LIMITS, EVENT_TABS, charLength } from "../events";
import { PUBLIC_LOCALE_CODES, type PublicLocale } from "../locales";

/** Request bodies of the events API (SPEC-0004 §7), shared by the editor and the API. */

const text = (max: number) =>
  z
    .string()
    .trim()
    .refine((s) => charLength(s) <= max, { message: `at most ${max} characters` });

/** Optional https link; an empty string means none. */
const link = z
  .string()
  .trim()
  .max(EVENT_LIMITS.url)
  .refine((s) => s === "" || /^https:\/\/[^\s]+$/.test(s), { message: "https link required" })
  .transform((s) => s || null);

export const eventTranslationSchema = z.object({
  title: text(EVENT_LIMITS.title).default(""),
  place: text(EVENT_LIMITS.place).default(""),
  summary: text(EVENT_LIMITS.summary).default(""),
  // Not trimmed: leading spaces can matter in Markdown.
  body: z
    .string()
    .refine((s) => charLength(s) <= EVENT_LIMITS.body, { message: `at most ${EVENT_LIMITS.body} characters` })
    .default(""),
  posterAlt: text(EVENT_LIMITS.posterAlt).default(""),
});
export type EventTranslationInput = z.infer<typeof eventTranslationSchema>;

const translations = z
  .record(z.string(), eventTranslationSchema)
  .refine((t) => Object.keys(t).every((k) => PUBLIC_LOCALE_CODES.includes(k as PublicLocale)), {
    message: "unknown locale",
  })
  .refine((t) => "en" in t && "zh-Hans" in t, { message: "English and Simplified Chinese are required" })
  .transform((t) => t as Partial<Record<PublicLocale, EventTranslationInput>>);

/** Fields saved together; a draft may leave most of them empty (PRD-0005 §4). */
export const eventFieldsSchema = z.object({
  startsAt: z.iso.datetime({ offset: true }).transform((s) => new Date(s)),
  endsAt: z.iso
    .datetime({ offset: true })
    .nullable()
    .default(null)
    .transform((s) => (s ? new Date(s) : null)),
  city: z.enum(EVENT_CITIES).nullable().default(null),
  address: text(EVENT_LIMITS.address)
    .default("")
    .transform((s) => s || null),
  mapUrl: link.default(""),
  registrationUrl: link.default(""),
  /** Full path or only its name part; omitted or empty = generate from the English title. */
  slug: z.string().trim().max(EVENT_LIMITS.slug).default(""),
  translations,
});
export type EventFieldsInput = z.infer<typeof eventFieldsSchema>;

export const createEventSchema = eventFieldsSchema;
export const saveEventSchema = eventFieldsSchema.extend({ version: z.number().int().positive() });
export type SaveEventInput = z.infer<typeof saveEventSchema>;

export const eventVersionSchema = z.object({ version: z.number().int().positive() });
export const eventVisibilitySchema = eventVersionSchema.extend({ showInPast: z.boolean() });

export const listEventsQuery = z.object({
  tab: z.enum(EVENT_TABS).default("upcoming"),
  cursor: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
