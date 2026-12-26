import { EVENT_TIME_ZONE, dublinDate } from "@scci/shared";

/**
 * Date and time of an event for display, always in Irish time (PRD-0005 §3.1, SPEC-0004 §9.3).
 * `locale` is a BCP 47 code such as "zh-Hans".
 */
export function formatEventWhen(locale: string, startsAt: Date, endsAt: Date | null) {
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: EVENT_TIME_ZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: EVENT_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  });
  if (!endsAt) return { date: date.format(startsAt), time: time.format(startsAt) };
  if (dublinDate(startsAt) === dublinDate(endsAt)) {
    return { date: date.format(startsAt), time: time.formatRange(startsAt, endsAt) };
  }
  // Spans several days: show both ends in full.
  const full = new Intl.DateTimeFormat(locale, {
    timeZone: EVENT_TIME_ZONE,
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return { date: date.formatRange(startsAt, endsAt), time: full.formatRange(startsAt, endsAt) };
}

/** Parts for the date block on cards: month, day and weekday. */
export function eventDateBlock(locale: string, startsAt: Date) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: EVENT_TIME_ZONE, ...options }).format(startsAt);
  return {
    month: part({ month: "short" }),
    day: part({ day: "numeric" }),
    weekday: part({ weekday: "short" }),
  };
}
