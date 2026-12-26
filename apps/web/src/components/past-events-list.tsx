"use client";

import Image from "next/image";
import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Select } from "@/components/ui/select";
import { DefaultArtwork } from "@/components/events/event-detail-view";
import { applyListQuery, parseListQuery, type ListQuery, type PastEventListItem } from "@/lib/events";

const DEFAULT_QUERY: ListQuery = { sort: "newest", place: null, page: 1 };
/** Radix Select does not allow an empty value, so "all locations" uses a sentinel. */
const ALL_PLACES = "all";

function toSearch(query: ListQuery) {
  const params = new URLSearchParams();
  if (query.sort !== "newest") params.set("sort", query.sort);
  if (query.place) params.set("place", query.place);
  if (query.page > 1) params.set("page", String(query.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** Reads sort / place / page from the URL (PRD-0003 §4). Must be rendered inside <Suspense>. */
export function PastEventsListFromUrl({ items }: { items: PastEventListItem[] }) {
  const searchParams = useSearchParams();
  return <PastEventsList items={items} query={parseListQuery(new URLSearchParams(searchParams))} />;
}

export function PastEventsList({
  items,
  query = DEFAULT_QUERY,
}: {
  items: PastEventListItem[];
  query?: ListQuery;
}) {
  const t = useTranslations("pastEvents");
  const router = useRouter();
  const pathname = usePathname();
  const result = applyListQuery(items, query);

  const places = [...new Map(items.map((e) => [e.place, e.placeName])).entries()];
  const navigate = (next: Partial<ListQuery>) =>
    router.replace(`${pathname}${toSearch({ ...query, page: 1, ...next })}`, { scroll: false });

  if (items.length === 0) {
    return <p className="mt-10 text-neutral-600">{t("empty")}</p>;
  }

  return (
    <>
      <div className="mt-8 flex flex-wrap items-end gap-4 border-b border-neutral-200 pb-6">
        <Select
          label={t("sort")}
          value={query.sort}
          onValueChange={(v) => navigate({ sort: v === "oldest" ? "oldest" : "newest" })}
          options={[
            { value: "newest", label: t("newest") },
            { value: "oldest", label: t("oldest") },
          ]}
        />
        <Select
          label={t("place")}
          value={query.place ?? ALL_PLACES}
          onValueChange={(v) => navigate({ place: v === ALL_PLACES ? null : v })}
          options={[
            { value: ALL_PLACES, label: t("allPlaces") },
            ...places.map(([key, name]) => ({ value: key, label: name })),
          ]}
        />
      </div>

      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {result.items.map((event) => (
          <li key={event.slug}>
            <EventCard event={event} />
          </li>
        ))}
      </ul>

      {result.totalPages > 1 && (
        <nav aria-label={t("pagination")} className="mt-10 flex items-center justify-center gap-4">
          <PageLink query={query} page={result.page - 1} disabled={result.page <= 1} label={t("previous")}>
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
          </PageLink>
          <span className="text-sm text-neutral-600">
            {t("pageStatus", { page: result.page, total: result.totalPages })}
          </span>
          <PageLink
            query={query}
            page={result.page + 1}
            disabled={result.page >= result.totalPages}
            label={t("next")}
            trailing
          >
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
          </PageLink>
        </nav>
      )}
    </>
  );
}

function PageLink({
  query,
  page,
  disabled,
  label,
  trailing,
  children,
}: {
  query: ListQuery;
  page: number;
  disabled: boolean;
  label: string;
  trailing?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const cls =
    "inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-medium transition";
  if (disabled) {
    return (
      <span className={`${cls} border-neutral-200 text-neutral-400`} aria-disabled="true">
        {!trailing && children}
        {label}
        {trailing && children}
      </span>
    );
  }
  return (
    <NextLink
      href={`${pathname}${toSearch({ ...query, page })}`}
      scroll={false}
      className={`${cls} border-brand-500 text-brand-700 hover:bg-brand-50`}
    >
      {!trailing && children}
      {label}
      {trailing && children}
    </NextLink>
  );
}

function EventCard({ event }: { event: PastEventListItem }) {
  const t = useTranslations("pastEvents");
  const format = useFormatter();
  const credit = event.cover?.credit;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition hover:border-brand-500 hover:shadow-md">
      {event.cover ? (
        <Image
          src={event.cover.src}
          alt={event.cover.alt}
          unoptimized={/^https?:/.test(event.cover.src)}
          width={event.cover.width}
          height={event.cover.height}
          sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
          className="aspect-[3/2] w-full object-cover"
        />
      ) : (
        <DefaultArtwork className="aspect-[3/2]" />
      )}
      <div className="flex flex-1 flex-col p-5" lang={event.lang}>
        <h2 className="text-lg leading-snug font-semibold text-brand-700">
          {/* Stretched link: the whole card is clickable (PRD-0003 §3). */}
          <Link
            href={`/events/past/${event.slug}`}
            className="group-focus-within:underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </h2>
        <dl className="mt-3 space-y-1.5 text-sm text-neutral-600">
          <div className="flex items-start gap-2">
            <dt className="sr-only">{t("date")}</dt>
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
            <dd>
              <time dateTime={event.date}>
                {format.dateTime(new Date(`${event.date}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
              </time>
            </dd>
          </div>
          <div className="flex items-start gap-2">
            <dt className="sr-only">{t("place")}</dt>
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
            <dd>{event.venue}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[15px] leading-relaxed text-neutral-700">{event.summary}</p>
        {credit && (
          <p className="relative z-10 mt-auto pt-4 text-xs text-neutral-500">
            <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {t("photoCredit", { author: credit.author })}
            </a>
            {" · "}
            <a
              href={credit.licenseUrl}
              target="_blank"
              rel="noopener noreferrer license"
              className="hover:underline"
            >
              {credit.license}
            </a>
          </p>
        )}
      </div>
    </article>
  );
}
