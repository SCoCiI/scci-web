import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { Link } from "@/i18n/navigation";
import { EventCard } from "@/components/events/event-card";
import { eventDateBlock, formatEventWhen } from "@/lib/event-format";
import { getUpcomingEvents, textFor } from "@/lib/events-db";

// P5 Upcoming events (docs/prd/0005-upcoming-events.md §6.1).
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "upcoming" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: t("title"),
    description: t("intro"),
    alternates: {
      canonical: `/${prefix}/events/upcoming`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/events/upcoming`])),
    },
  };
}

export default async function UpcomingEventsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await connection();
  const t = await getTranslations("upcoming");
  const places = await getTranslations("places");
  const events = await getUpcomingEvents();

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 text-lg text-neutral-600">{t("intro")}</p>

      {events === null && (
        <p className="mt-10 rounded-xl bg-amber-50 px-5 py-4 text-amber-900">{t("loadError")}</p>
      )}
      {events?.length === 0 && (
        <div className="mt-10 rounded-2xl border border-neutral-200 bg-white px-6 py-10 text-center">
          <p className="text-lg text-neutral-700">{t("empty")}</p>
          <Link
            href="/events/past"
            className="mt-4 inline-block font-medium text-brand-700 underline underline-offset-2"
          >
            {t("seePast")}
          </Link>
        </div>
      )}
      {events && events.length > 0 && (
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e) => {
            const { text, lang, dir } = textFor(e, locale);
            const when = formatEventWhen(locale, new Date(e.startsAt), e.endsAt ? new Date(e.endsAt) : null);
            return (
              <li key={e.id}>
                <EventCard
                  event={{
                    href: `/events/upcoming/${e.slug}`,
                    title: text.title,
                    summary: text.summary,
                    location: [text.place, e.city ? places(e.city) : null].filter(Boolean).join(" · "),
                    time: `${when.date} · ${when.time}`,
                    dateBlock: eventDateBlock(locale, new Date(e.startsAt)),
                    poster: e.poster ? { ...e.poster, alt: text.posterAlt } : null,
                    lang,
                    dir,
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
