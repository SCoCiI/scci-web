import { CalendarPlus, Clock, ExternalLink, Map as MapIcon, MapPin } from "lucide-react";
import Image from "next/image";
import { EventBody } from "./event-body";

/**
 * Detail of one event (PRD-0005 §6.2). Shared by the public pages and the back-office preview,
 * so authors see exactly what visitors will see. All text comes in through props.
 */

export interface EventDetailData {
  title: string;
  place: string;
  cityName: string | null;
  summary: string;
  body: string;
  /** Already formatted for the page language, e.g. "Saturday 15 January 2027". */
  date: string;
  /** e.g. "2:00 pm – 4:00 pm (Irish time)". */
  time: string;
  address: string | null;
  mapUrl: string | null;
  registrationUrl: string | null;
  poster: { url: string; width: number; height: number; alt: string } | null;
  /** Language of the text, for `lang` and direction. */
  lang: string;
  dir: "ltr" | "rtl";
}

export interface EventDetailLabels {
  register: string;
  addToCalendar: string;
  map: string;
  /** Shown when the page language has no version and English is used instead. */
  fallbackNotice?: string;
}

export function EventDetailView({
  event,
  labels,
  calendarUrl,
  past = false,
}: {
  event: EventDetailData;
  labels: EventDetailLabels;
  calendarUrl?: string;
  /** In the past-events section: no registration, no calendar (PRD-0005 §7.2). */
  past?: boolean;
}) {
  const location = [event.place, event.cityName].filter(Boolean).join(" · ");
  return (
    <article lang={event.lang} dir={event.dir}>
      {labels.fallbackNotice && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {labels.fallbackNotice}
        </p>
      )}
      <div className="overflow-hidden rounded-2xl bg-brand-50">
        {event.poster ? (
          <Image
            src={event.poster.url}
            width={event.poster.width}
            height={event.poster.height}
            alt={event.poster.alt}
            unoptimized
            sizes="(min-width: 768px) 720px, 100vw"
            className="mx-auto max-h-[70vh] w-auto"
          />
        ) : (
          <DefaultArtwork />
        )}
      </div>

      <h1 className="mt-8 text-3xl font-bold text-brand-700 sm:text-4xl">{event.title}</h1>
      {event.summary && <p className="mt-3 text-lg text-neutral-600">{event.summary}</p>}

      <ul className="mt-6 space-y-3 rounded-2xl border border-neutral-200 p-5 text-[15px] text-neutral-800">
        <li className="flex gap-3">
          <Clock className="mt-0.5 size-5 shrink-0 text-brand-500" aria-hidden />
          <div>
            <span className="font-semibold">{event.date}</span>
            <br />
            {event.time}
          </div>
        </li>
        <li className="flex gap-3">
          <MapPin className="mt-0.5 size-5 shrink-0 text-brand-500" aria-hidden />
          <div>
            <span className="font-semibold">{location}</span>
            {event.address && (
              <>
                <br />
                <span dir="ltr">{event.address}</span>
              </>
            )}
          </div>
        </li>
        {event.mapUrl && (
          <li className="flex gap-3">
            <MapIcon className="mt-0.5 size-5 shrink-0 text-brand-500" aria-hidden />
            <div>
              <a
                href={event.mapUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="text-brand-700 underline underline-offset-2"
              >
                {labels.map}
              </a>
            </div>
          </li>
        )}
      </ul>

      {!past && (event.registrationUrl || calendarUrl) && (
        <div className="mt-6 flex flex-wrap gap-3">
          {event.registrationUrl && (
            <a
              href={event.registrationUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-900"
            >
              {labels.register}
              <ExternalLink className="size-4" aria-hidden />
            </a>
          )}
          {calendarUrl && (
            <a
              href={calendarUrl}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-brand-700 px-5 font-semibold text-brand-700 hover:bg-brand-50"
            >
              <CalendarPlus className="size-4" aria-hidden />
              {labels.addToCalendar}
            </a>
          )}
        </div>
      )}

      <div className="mt-4">
        <EventBody markdown={event.body} />
      </div>
    </article>
  );
}

/** Shown when an event has no poster: the brand colours in a calm pattern. */
export function DefaultArtwork({ className = "aspect-[2/1]" }: { className?: string }) {
  return (
    <div className={`relative w-full overflow-hidden bg-brand-700 ${className}`} aria-hidden>
      <div className="absolute -start-1/4 -top-1/2 size-[120%] rounded-full bg-brand-500/40" />
      <div className="absolute -end-1/4 -bottom-1/2 size-[90%] rounded-full bg-brand-900/50" />
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-4xl font-bold tracking-[0.3em] text-white/90 sm:text-5xl">SCCI</span>
      </div>
    </div>
  );
}
