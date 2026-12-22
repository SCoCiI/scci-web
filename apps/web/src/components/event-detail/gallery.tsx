"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface GallerySlide {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  caption?: string;
  credit?: ReactNode;
}

/**
 * Photo carousel: swipe on touch screens, arrow buttons and keyboard arrows elsewhere.
 * No autoplay (accessibility). Uses native scroll snapping, no extra library.
 */
export function Gallery({ slides }: { slides: GallerySlide[] }) {
  const t = useTranslations("eventDetail");
  const labels = {
    region: t("gallery"),
    previous: t("previous"),
    next: t("next"),
    status: (current: number, total: number) => t("slide", { current, total }),
  };
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const root = track.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) setIndex(Number((e.target as HTMLElement).dataset.index));
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("li").forEach((li) => observer.observe(li));
    return () => observer.disconnect();
  }, []);

  const go = useCallback(
    (i: number) => {
      const root = track.current;
      const target = Math.max(0, Math.min(slides.length - 1, i));
      const li = root?.children[target] as HTMLElement | undefined;
      if (root && li) root.scrollTo({ left: li.offsetLeft - root.offsetLeft, behavior: "smooth" });
    },
    [slides.length],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    if (e.key === "ArrowRight") go(index + (rtl ? -1 : 1));
    if (e.key === "ArrowLeft") go(index + (rtl ? 1 : -1));
  };

  const current = slides[index];

  return (
    <div role="region" aria-roledescription="carousel" aria-label={labels.region} onKeyDown={onKeyDown}>
      <div className="relative overflow-hidden rounded-2xl bg-neutral-900">
        <ul
          ref={track}
          className="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto scroll-smooth [&::-webkit-scrollbar]:hidden"
          tabIndex={0}
        >
          {slides.map((s, i) => (
            <li
              key={s.id}
              data-index={i}
              aria-roledescription="slide"
              aria-label={labels.status(i + 1, slides.length)}
              className="relative w-full shrink-0 snap-center"
            >
              <div className="relative h-[min(68vh,560px)] w-full">
                <Image
                  src={s.src}
                  alt={s.alt}
                  fill
                  sizes="(min-width: 1024px) 1024px, 100vw"
                  className="object-contain"
                />
              </div>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          aria-label={labels.previous}
          className="absolute start-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-brand-700 shadow transition hover:bg-white disabled:opacity-0"
        >
          <ChevronLeft className="size-5 rtl:rotate-180" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => go(index + 1)}
          disabled={index === slides.length - 1}
          aria-label={labels.next}
          className="absolute end-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-brand-700 shadow transition hover:bg-white disabled:opacity-0"
        >
          <ChevronRight className="size-5 rtl:rotate-180" aria-hidden />
        </button>
        <span className="absolute end-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white tabular-nums">
          {index + 1} / {slides.length}
        </span>
      </div>

      <div
        className="mt-3 flex min-h-10 flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
        aria-live="polite"
      >
        <p className="text-[15px] text-neutral-700">{current?.caption}</p>
        {current?.credit}
      </div>

      <ol className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {slides.map((s, i) => (
          <li key={s.id} className="shrink-0">
            <button
              type="button"
              onClick={() => go(i)}
              aria-label={labels.status(i + 1, slides.length)}
              aria-current={i === index ? "true" : undefined}
              className={cn(
                "relative block h-14 w-20 overflow-hidden rounded-lg ring-2 transition",
                i === index ? "ring-brand-500" : "opacity-70 ring-transparent hover:opacity-100",
              )}
            >
              <Image src={s.src} alt="" fill sizes="80px" className="object-cover" />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
