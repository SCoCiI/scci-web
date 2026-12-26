import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { dublinDate } from "@scci/shared";
import { Link } from "@/i18n/navigation";
import { textFor, type PublicEvent } from "@/lib/events-db";
import { DefaultArtwork } from "./event-detail-view";
import { EventBody } from "./event-body";

/**
 * Past-event page generated from a back-office event (PRD-0005 §7.2). Same layout as the custom
 * pages (hero with title, date and place, then the body), without the sections only custom pages
 * have (press, thanks, gallery); no registration or calendar.
 */
export async function GeneratedPastEvent({ locale, event }: { locale: string; event: PublicEvent }) {
  const t = await getTranslations("eventDetail");
  const tu = await getTranslations("upcoming");
  const places = await getTranslations("places");
  const format = await getFormatter();
  const { text, lang, dir, fallback } = textFor(event, locale);
  const date = dublinDate(new Date(event.startsAt));
  const location = [text.place, event.city ? places(event.city) : null].filter(Boolean).join(" · ");

  return (
    <article>
      <header className="relative isolate overflow-hidden bg-neutral-900">
        {event.poster ? (
          <Image
            src={event.poster.url}
            alt={text.posterAlt}
            fill
            priority
            unoptimized
            sizes="100vw"
            className="-z-10 object-cover opacity-80"
          />
        ) : (
          <div className="absolute inset-0 -z-10">
            <DefaultArtwork className="h-full" />
          </div>
        )}
        <div
          className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/35 to-black/10"
          aria-hidden
        />
        <div className="mx-auto flex min-h-[360px] max-w-6xl flex-col justify-end px-4 pt-24 pb-10 sm:min-h-[440px] sm:px-6 lg:px-8">
          <Link
            href="/events/past"
            className="mb-6 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm text-white backdrop-blur transition hover:bg-white/25"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {t("backToList")}
          </Link>
          <h1
            lang={lang}
            dir={dir}
            className="max-w-4xl text-3xl leading-tight font-bold text-white sm:text-5xl"
          >
            {text.title}
          </h1>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-white/90">
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="size-4" aria-hidden />
              <time dateTime={date}>
                {format.dateTime(new Date(`${date}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
              </time>
            </span>
            <span className="inline-flex items-center gap-2" lang={lang}>
              <MapPin className="size-4" aria-hidden />
              {location}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6" lang={lang} dir={dir}>
        {fallback && (
          <p lang={locale} className="mb-8 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {tu("fallback")}
          </p>
        )}
        {text.summary && <p className="text-xl leading-relaxed text-neutral-700">{text.summary}</p>}
        <EventBody markdown={text.body} />
      </div>
    </article>
  );
}
