import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleInfo, PUBLIC_LOCALES, type PublicLocale } from "@scci/shared";
import { PAST_EVENTS } from "../../../../../content/events";
import type { PastEventListItem } from "@/lib/events";
import { PastEventsList, PastEventsListFromUrl } from "@/components/past-events-list";

// P4 Past events list (docs/prd/0003-past-events-list.md).
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pastEvents" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: t("title"),
    description: t("intro"),
    alternates: {
      canonical: `/${prefix}/events/past`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/events/past`])),
    },
  };
}

export default async function PastEventsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pastEvents");
  const places = await getTranslations("places");

  const items: PastEventListItem[] = PAST_EVENTS.map((e) => {
    const text = e.text[locale as PublicLocale];
    return {
      slug: e.slug,
      date: e.date,
      place: e.place,
      placeName: places(e.place),
      title: text.title,
      venue: text.venue,
      summary: text.summary,
      cover: { ...e.cover, alt: text.coverAlt },
    };
  });

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 text-lg text-neutral-600">{t("intro")}</p>
      {/* Without JavaScript (or before hydration) the default order is shown. */}
      <Suspense fallback={<PastEventsList items={items} />}>
        <PastEventsListFromUrl items={items} />
      </Suspense>
    </section>
  );
}
