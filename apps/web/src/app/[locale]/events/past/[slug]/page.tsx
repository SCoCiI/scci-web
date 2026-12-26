import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleInfo, type PublicLocale } from "@scci/shared";
import { PAST_EVENTS } from "../../../../../../content/events";
import { EVENT_DETAILS } from "../../../../../../content/events/details";
import { Link } from "@/i18n/navigation";
import type { EventDetail, EventDetailText } from "@/lib/event-detail";
import { LinkPanels } from "@/components/event-detail/link-panels";
import { Gallery } from "@/components/event-detail/gallery";
import { PhotoCredit } from "@/components/event-detail/photo-credit";
import { CreditPopover } from "@/components/event-detail/credit-popover";
import { GeneratedPastEvent } from "@/components/events/generated-past-event";
import { getPublicEvent, textFor } from "@/lib/events-db";

// Past-event detail. Custom pages from the repository are generated at build time for the
// locales with finished text (see EventDetail.text); any other path is looked up among the ended
// events from the back office and rendered per request from cached data (PRD-0005 §7,
// ADR-0002 §11). The repository wins when both have the same path.
type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return Object.values(EVENT_DETAILS).flatMap((d) =>
    Object.keys(d.text).map((locale) => ({ locale, slug: d.slug })),
  );
}

function loadCustom(locale: string, slug: string) {
  const detail = EVENT_DETAILS[slug];
  const event = PAST_EVENTS.find((e) => e.slug === slug);
  const text = detail?.text[locale as PublicLocale];
  if (!detail || !event || !text) return null;
  return { detail, event, text, listText: event.text[locale as PublicLocale] };
}

const isRepositoryEvent = (slug: string) => slug in EVENT_DETAILS || PAST_EVENTS.some((e) => e.slug === slug);

/**
 * An ended back-office event that may be shown in the past list, or 404.
 * No `connection()` here: this route is statically generated for the custom pages, and a dynamic
 * API at request time would fail with DYNAMIC_SERVER_USAGE. Paths not generated at build time are
 * rendered on first request and cached like the data they use (tag `events`, hourly), and the build
 * never reaches this branch, so nothing is fetched without an API.
 */
async function loadGenerated(slug: string) {
  if (isRepositoryEvent(slug)) notFound();
  const event = await getPublicEvent(slug);
  if (!event || !event.ended || !event.showInPast) notFound();
  return event;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const custom = loadCustom(locale, slug);
  if (!custom) {
    const event = await loadGenerated(slug);
    const { text } = textFor(event, locale);
    const prefix = getLocaleInfo(locale)?.prefix ?? locale;
    return {
      title: text.title,
      description: text.summary,
      alternates: { canonical: `/${prefix}/events/past/${slug}` },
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
  const { detail, listText } = custom;
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: listText.title,
    description: listText.summary,
    alternates: { canonical: `/${prefix}/events/past/${slug}` },
    openGraph: {
      title: listText.title,
      description: listText.summary,
      type: "article",
      images: [{ url: detail.hero.src, width: detail.hero.width, height: detail.hero.height }],
    },
  };
}

function Posters({ detail, text }: { detail: EventDetail; text: EventDetailText }) {
  return (
    <figure className="my-6 md:float-end md:ms-8 md:mb-4 md:w-80">
      <div className="grid grid-cols-2 gap-3">
        {detail.posters.map((id) => {
          const img = detail.images[id]!;
          return (
            <a key={id} href={img.src} target="_blank" rel="noopener noreferrer" className="block">
              <Image
                src={img.src}
                alt={text.images[id]?.alt ?? ""}
                width={img.width}
                height={img.height}
                sizes="(min-width: 768px) 160px, 50vw"
                className="rounded-lg shadow-md ring-1 ring-neutral-200 transition hover:shadow-lg"
              />
            </a>
          );
        })}
      </div>
      {text.posterCredit && (
        <figcaption className="mt-2 text-center text-xs text-neutral-500">{text.posterCredit}</figcaption>
      )}
    </figure>
  );
}

function Epigraph({ text, fontCreditLabel }: { text: EventDetailText; fontCreditLabel: string }) {
  const e = text.epigraph;
  if (!e) return null;
  return (
    <figure className="mx-auto mb-14 max-w-2xl text-center">
      <div className="mx-auto mb-8 h-px w-16 bg-brand-gradient" aria-hidden />
      {e.image && (
        <div className="relative mx-auto mb-6 w-full max-w-xl">
          {/* Seal-script rendering, tinted with the brand colour via a CSS mask. Decorative only. */}
          <div
            aria-hidden
            className="w-full bg-brand-700"
            style={{
              aspectRatio: `${e.image.width} / ${e.image.height}`,
              maskImage: `url(${e.image.src})`,
              WebkitMaskImage: `url(${e.image.src})`,
              maskSize: "contain",
              WebkitMaskSize: "contain",
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
              maskPosition: "center",
              WebkitMaskPosition: "center",
            }}
          />
          <div className="absolute end-0 -top-6 sm:-end-8 sm:-top-3">
            <CreditPopover
              label={fontCreditLabel}
              credit={e.image.credit}
              creditUrl={e.image.creditUrl}
              license={e.image.license}
              licenseUrl={e.image.licenseUrl}
            />
          </div>
        </div>
      )}
      <blockquote
        className={
          e.image
            ? "font-serif text-xl tracking-[0.3em] text-brand-700"
            : "font-serif text-3xl leading-relaxed tracking-[0.2em] text-brand-700 sm:text-4xl"
        }
      >
        {e.quote}
      </blockquote>
      <figcaption className="mt-3 space-y-1">
        <p className="text-sm tracking-wider text-brand-500">—— {e.source}</p>
        {e.gloss && <p className="text-sm text-neutral-500">{e.gloss}</p>}
      </figcaption>
      <div className="mx-auto mt-8 h-px w-16 bg-brand-gradient" aria-hidden />
    </figure>
  );
}

function Elegy({ text }: { text: EventDetailText }) {
  const e = text.elegy;
  if (!e) return null;
  return (
    <section aria-label={e.title} className="mx-auto mt-16 max-w-xl text-center">
      <div className="mx-auto mb-8 h-px w-16 bg-brand-gradient" aria-hidden />
      {e.title && <h2 className="mb-6 justify-center text-brand-500 after:hidden">{e.title}</h2>}
      <div className="space-y-3 font-serif text-lg leading-loose tracking-wider text-brand-900 sm:text-xl">
        {e.lines.map((line) => (
          <p key={line} className="mt-0!">
            {line}
          </p>
        ))}
      </div>
      <div className="mx-auto mt-8 h-px w-16 bg-brand-gradient" aria-hidden />
    </section>
  );
}

function Photo({ id, detail, text }: { id: string; detail: EventDetail; text: EventDetailText }) {
  const img = detail.images[id];
  if (!img) return null;
  const t = text.images[id];
  return (
    <figure className="clear-both my-8">
      <Image
        src={img.src}
        alt={t?.alt ?? ""}
        width={img.width}
        height={img.height}
        sizes="(min-width: 768px) 768px, 100vw"
        className="w-full rounded-2xl"
      />
      <figcaption className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {t?.caption && <span className="text-sm text-neutral-600">{t.caption}</span>}
        <PhotoCredit credit={img.credit} />
      </figcaption>
    </figure>
  );
}

export default async function PastEventDetailPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const custom = loadCustom(locale, slug);
  if (!custom) return <GeneratedPastEvent locale={locale} event={await loadGenerated(slug)} />;
  const { detail, event, text, listText } = custom;
  const t = await getTranslations("eventDetail");
  const format = await getFormatter();
  const Body = await detail.loadBody(locale as PublicLocale);

  const slides = detail.gallery.map((id) => {
    const img = detail.images[id]!;
    return {
      id,
      src: img.src,
      width: img.width,
      height: img.height,
      alt: text.images[id]?.alt ?? "",
      caption: text.images[id]?.caption,
      credit: <PhotoCredit credit={img.credit} />,
    };
  });

  return (
    <article>
      {/* Hero */}
      <header className="relative isolate overflow-hidden bg-neutral-900">
        <Image
          src={detail.hero.src}
          alt={text.heroAlt}
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover opacity-80"
        />
        <div
          className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/35 to-black/10"
          aria-hidden
        />
        <div className="mx-auto flex min-h-[420px] max-w-6xl flex-col justify-end px-4 pt-24 pb-10 sm:min-h-[520px] sm:px-6 lg:px-8">
          <Link
            href="/events/past"
            className="mb-6 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm text-white backdrop-blur transition hover:bg-white/25"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {t("backToList")}
          </Link>
          <h1 className="max-w-4xl text-3xl leading-tight font-bold text-white sm:text-5xl">
            {listText.title}
          </h1>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-white/90">
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="size-4" aria-hidden />
              <time dateTime={event.date}>
                {format.dateTime(new Date(`${event.date}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
              </time>
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="size-4" aria-hidden />
              {listText.venue}
            </span>
          </div>
          <PhotoCredit credit={detail.hero.credit} className="mt-6 text-white/60 [&_a]:text-white/70" />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Press / social / archive */}
        <div className="relative z-10 -mt-8">
          <LinkPanels media={text.media} social={text.social} archive={text.archive} />
        </div>

        {/* Body */}
        <div className="prose-scci mx-auto mt-14 max-w-3xl">
          <Body
            components={{
              Elegy: () => <Elegy text={text} />,
              Epigraph: () => <Epigraph text={text} fontCreditLabel={t("fontCredit")} />,
              Posters: () => <Posters detail={detail} text={text} />,
              Photo: ({ id }: { id: string }) => <Photo id={id} detail={detail} text={text} />,
            }}
          />
        </div>

        {/* Thanks */}
        <section className="mx-auto mt-16 max-w-5xl rounded-2xl border border-neutral-200 p-6 sm:p-8">
          <h2 className="text-sm font-semibold tracking-wider text-brand-700 uppercase">{t("thanks")}</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {text.thanks.map((p) => (
              <li key={p.name} className="rounded-xl bg-neutral-50 px-4 py-3">
                <p className="text-[15px] font-medium text-neutral-800">{p.name}</p>
                {p.role && <p className="mt-0.5 text-xs text-neutral-500">{p.role}</p>}
              </li>
            ))}
          </ul>
        </section>

        {/* Gallery */}
        <section className="mx-auto mt-16 max-w-5xl">
          <h2 className="mb-5 text-sm font-semibold tracking-wider text-brand-700 uppercase">
            {t("gallery")}
          </h2>
          <Gallery slides={slides} />
        </section>
      </div>
    </article>
  );
}
