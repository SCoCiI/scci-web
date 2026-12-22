import type { ComponentType } from "react";
import type { PublicLocale } from "@scci/shared";
import type { ImageCredit } from "./events";

/**
 * Data for a custom past-event detail page (docs/prd/0003-past-events-list.md; detail PRD pending).
 * Each event folder exports one of these; the page layout lives in the shared components.
 */

/** Credit shown under a photo. `author` may be a person or a group label such as "SCCI 志愿者". */
export interface PhotoCredit extends Partial<ImageCredit> {
  author: string;
}

export interface DetailImage {
  src: string;
  width: number;
  height: number;
  credit?: PhotoCredit;
}

export interface DetailLink {
  href: string | null; // null = not available yet ("in progress")
  /** Shown as the link text. */
  title: string;
  /** Source or platform, e.g. "Irish Independent", "Instagram". */
  source: string;
  note?: string;
}

/** Text of a detail page in one locale. */
export interface EventDetailText {
  heroAlt: string;
  media: DetailLink[];
  social: DetailLink[];
  archive: DetailLink[];
  thanks: { name: string; role?: string }[];
  /** Alt text and caption for each image, keyed by image id. */
  images: Record<string, { alt: string; caption?: string }>;
  posterCredit?: string;
  /** Optional elegy (one line per entry) shown after the body. */
  elegy?: { title?: string; lines: string[] };
  /** Optional epigraph shown at the top of the body. */
  epigraph?: {
    quote: string;
    source: string;
    gloss?: string;
    /** Decorative rendering (e.g. seal script). Shown above the plain-text quote, hidden from screen readers. */
    image?: {
      src: string;
      width: number;
      height: number;
      credit: string;
      creditUrl?: string;
      license?: string;
      licenseUrl?: string;
    };
  };
}

export interface EventDetail {
  slug: string;
  hero: DetailImage;
  /** Images referenced by id from the body and gallery. */
  images: Record<string, DetailImage>;
  posters: string[];
  inline: string[];
  gallery: string[];
  /** Locales that have a complete detail page. Others are not generated yet. */
  text: Partial<Record<PublicLocale, EventDetailText>>;
  /** Body MDX per locale. */
  loadBody: (locale: PublicLocale) => Promise<ComponentType<{ components?: Record<string, unknown> }>>;
}
