import type { PublicLocale } from "@scci/shared";

/** Localized list text for one past event. Every public locale is required (PRD-0003 §2). */
export interface PastEventText {
  title: string;
  /** Venue as shown to visitors, e.g. "GPO, O'Connell Street, Dublin". */
  venue: string;
  summary: string;
  coverAlt: string;
}

export interface ImageCredit {
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
}

export interface PastEvent {
  /** URL segment: `YYYY-MM-DD-short-name`. */
  slug: string;
  /** ISO date (local date of the event). */
  date: string;
  /** City key used by the location filter; display name is `places.<key>` in the message files. */
  place: string;
  cover: { src: string; width: number; height: number; credit?: ImageCredit };
  text: Record<PublicLocale, PastEventText>;
}

/** Fields sent to the client list for one locale. */
export interface PastEventListItem {
  slug: string;
  date: string;
  place: string;
  placeName: string;
  title: string;
  venue: string;
  summary: string;
  /** Null for events from the back office without a poster: the default artwork is shown. */
  cover: { src: string; width: number; height: number; alt: string; credit?: ImageCredit } | null;
  /** Language of the text when it differs from the page (English fallback, PRD-0005 §7.2). */
  lang?: string;
}

export type SortOrder = "newest" | "oldest";
export const PAGE_SIZE = 12;

export interface ListQuery {
  sort: SortOrder;
  place: string | null;
  page: number;
}

export function parseListQuery(params: URLSearchParams): ListQuery {
  const sort = params.get("sort") === "oldest" ? "oldest" : "newest";
  const place = params.get("place") || null;
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  return { sort, place, page };
}

/** Filters, sorts and paginates the list (PRD-0003 §4). Pure, so it is unit-tested. */
export function applyListQuery(items: PastEventListItem[], query: ListQuery) {
  const filtered = query.place ? items.filter((e) => e.place === query.place) : items;
  const sorted = [...filtered].sort((a, b) =>
    query.sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
  );
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(query.page, totalPages);
  return {
    items: sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    totalPages,
    total: sorted.length,
  };
}

/**
 * Past events from the repository and from the back office in one list (ADR-0002 §11): when both
 * have the same path, the repository's custom page wins.
 */
export function mergePastEvents(repository: PastEventListItem[], database: PastEventListItem[]) {
  const custom = new Set(repository.map((e) => e.slug));
  return [...repository, ...database.filter((e) => !custom.has(e.slug))];
}
