import type { PublicLocale } from "./locales";

/**
 * Upcoming events (docs/prd/0005-upcoming-events.md, docs/spec/0004-upcoming-events.md).
 * Shared by the API (validation) and the back office (forms, completeness hints).
 */

/** City keys in display order (SPEC-0004 §4.5). Names are `places.<key>` in the message files. */
export const EVENT_CITIES = [
  "dublin",
  "cork",
  "limerick",
  "galway",
  "waterford",
  "kilkenny",
  "drogheda",
  "dundalk",
  "athlone",
  "sligo",
  "swords",
  "bray",
  "maynooth",
  "other",
  "online",
] as const;
export type EventCity = (typeof EVENT_CITIES)[number];

export const EVENT_STATUSES = ["draft", "pending", "published", "unpublished"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** Tabs of the back-office list (PRD-0005 §5.1). "ended" is derived from the time. */
export const EVENT_TABS = ["upcoming", "pending", "draft", "unpublished", "ended"] as const;
export type EventTab = (typeof EVENT_TABS)[number];

/** Languages every event must have (PRD-0005 §3.3). */
export const REQUIRED_EVENT_LOCALES = ["en", "zh-Hans"] as const satisfies readonly PublicLocale[];

/** Maximum lengths in Unicode characters (PRD-0005 §3.2, SPEC-0004 §4.2). */
export const EVENT_LIMITS = {
  title: 80,
  place: 80,
  summary: 200,
  body: 10_000,
  posterAlt: 200,
  address: 200,
  url: 500,
  slug: 60,
} as const;

export const EVENT_TIME_ZONE = "Europe/Dublin";

/** Length in Unicode code points, matching MySQL utf8mb4 character counts. */
export const charLength = (s: string) => [...s].length;

// ── Time (Europe/Dublin) ────────────────────────────────────────────────────────────

function dublinParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: EVENT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Calendar date of an instant in Ireland, as YYYY-MM-DD. */
export function dublinDate(date: Date): string {
  const p = dublinParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Wall-clock time of an instant in Ireland, as YYYY-MM-DDTHH:mm (for `datetime-local`). */
export function toDublinLocal(date: Date): string {
  const p = dublinParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * Instant of an Irish wall-clock time (`YYYY-MM-DDTHH:mm[:ss]`). Ireland is UTC+1 in summer and
 * UTC+0 in winter. Ambiguous times (the autumn hour that occurs twice) take the first occurrence;
 * times that do not exist (the spring-forward hour) move forward by an hour.
 */
export function fromDublinLocal(local: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local);
  if (!m) throw new Error(`invalid local time: ${local}`);
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0)) as number[];
  const naive = Date.UTC(y!, mo! - 1, d!, h!, mi!, s!);
  const summer = new Date(naive - 60 * 60_000);
  if (toDublinLocal(summer) === local.slice(0, 16)) return summer;
  return new Date(naive);
}

/**
 * When an event counts as ended (PRD-0005 §4): its end time, or 23:59:59 in Ireland on its
 * start day when it has none.
 */
export function effectiveEndsAt(startsAt: Date, endsAt: Date | null): Date {
  if (endsAt) return endsAt;
  return new Date(fromDublinLocal(`${dublinDate(startsAt)}T23:59:59`).getTime() + 999);
}

// ── URL paths ───────────────────────────────────────────────────────────────────────

export const EVENT_SLUG_PATTERN = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Turns a title into the name part of a path: lowercase ASCII words joined by hyphens. */
export function slugName(title: string, maxLength: number): string {
  const words = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (words.length <= maxLength) return words;
  const cut = words.slice(0, maxLength);
  return cut.includes("-") && words[maxLength] !== "-" ? cut.slice(0, cut.lastIndexOf("-")) : cut;
}

/**
 * Builds the path for an event starting on `date` (YYYY-MM-DD). `wanted` may be a full path or
 * only the name part; the date part always follows the start date (SPEC-0004 §4.4).
 * Returns null when the name part is unusable.
 */
export function eventSlug(date: string, wanted: string): string | null {
  const name = wanted.replace(/^\d{4}-\d{2}-\d{2}-/, "");
  const max = EVENT_LIMITS.slug - date.length - 1;
  if (!SLUG_NAME_PATTERN.test(name) || name.length > max) return null;
  return `${date}-${name}`;
}

/** A path generated from the English title, or a placeholder while it is empty. */
export function suggestEventSlug(date: string, englishTitle: string, random: () => string): string {
  const name = slugName(englishTitle, EVENT_LIMITS.slug - date.length - 1);
  return `${date}-${name || `event-${random()}`}`;
}

// ── Completeness (PRD-0005 §4, SPEC-0004 §6.1) ──────────────────────────────────────

export interface EventTranslationFields {
  title: string;
  place: string;
  summary: string;
  body: string;
  posterAlt: string;
}

export interface EventCompletenessInput {
  startsAt: Date | null;
  endsAt: Date | null;
  city: string | null;
  hasPoster: boolean;
  translations: Partial<Record<PublicLocale, EventTranslationFields>>;
}

/**
 * Fields still missing before the event can be submitted or published, such as
 * `["city", "title.en", "posterAlt.ja"]`. Empty when complete.
 */
export function missingEventFields(e: EventCompletenessInput): string[] {
  const missing: string[] = [];
  if (!e.startsAt) missing.push("startsAt");
  if (e.startsAt && e.endsAt && e.endsAt <= e.startsAt) missing.push("endsAt");
  if (!e.city) missing.push("city");
  for (const locale of REQUIRED_EVENT_LOCALES) {
    if (!e.translations[locale]) missing.push(`translations.${locale}`);
  }
  for (const [locale, t] of Object.entries(e.translations)) {
    if (!t) continue;
    for (const field of ["title", "place", "summary"] as const) {
      if (!t[field].trim()) missing.push(`${field}.${locale}`);
    }
    if (e.hasPoster && !t.posterAlt.trim()) missing.push(`posterAlt.${locale}`);
  }
  return missing;
}
