import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleInfo } from "@scci/shared";
import { Link } from "@/i18n/navigation";
import { EventDetailView } from "@/components/events/event-detail-view";
import { formatEventWhen } from "@/lib/event-format";
import { getPublicEvent, textFor, type PublicEvent } from "@/lib/events-db";

// P5 Upcoming event detail (docs/prd/0005-upcoming-events.md §6.2, SPEC-0004 §9.3).
type Props = { params: Promise<{ locale: string; slug: string }> };

async function load(locale: string, slug: string): Promise<PublicEvent> {
  await connection();
  const event = await getPublicEvent(slug);
  if (!event) notFound();
  if (event.ended) {
    // Ended events live on in the past-events section (PRD-0005 §7.1).
    if (event.showInPast)
      permanentRedirect(`/${getLocaleInfo(locale)?.prefix ?? locale}/events/past/${slug}`);
    notFound();
  }
  return event;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const event = await load(locale, slug);
  const { text } = textFor(event, locale);
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: text.title,
    description: text.summary,
    alternates: { canonical: `/${prefix}/events/upcoming/${slug}` },
    openGraph: {
      title: text.title,
      description: text.summary,
      type: "article",
      ...(event.poster && {
        images: [{ url: event.poster.url, width: event.poster.width, height: event.poster.height }],
      }),
    },
  };
}

export default async function UpcomingEventPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const event = await load(locale, slug);
  const t = await getTranslations("upcoming");
  const places = await getTranslations("places");
  const { text, lang, dir, fallback } = textFor(event, locale);
  const when = formatEventWhen(
    locale,
    new Date(event.startsAt),
    event.endsAt ? new Date(event.endsAt) : null,
  );
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Link
        href="/events/upcoming"
        className="mb-6 inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-brand-700"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {t("backToList")}
      </Link>
      <EventDetailView
        event={{
          title: text.title,
          place: text.place,
          cityName: event.city ? places(event.city) : null,
          summary: text.summary,
          body: text.body,
          date: when.date,
          time: t("timeWithZone", { time: when.time }),
          address: event.address,
          mapUrl: event.mapUrl,
          registrationUrl: event.registrationUrl,
          poster: event.poster ? { ...event.poster, alt: text.posterAlt } : null,
          lang,
          dir,
        }}
        labels={{
          register: t("register"),
          addToCalendar: t("addToCalendar"),
          map: t("map"),
          fallbackNotice: fallback ? t("fallback") : undefined,
        }}
        calendarUrl={`/${prefix}/events/upcoming/${slug}/calendar`}
      />
    </div>
  );
}
