import { MapPin } from "lucide-react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { DefaultArtwork } from "./event-detail-view";

/** One upcoming event in the list (PRD-0005 §6.1): image with a date block, then the text. */
export interface EventCardData {
  href: string;
  title: string;
  summary: string;
  location: string;
  time: string;
  dateBlock: { month: string; day: string; weekday: string };
  poster: { url: string; width: number; height: number; alt: string } | null;
  lang: string;
  dir: "ltr" | "rtl";
}

export function EventCard({ event }: { event: EventCardData }) {
  return (
    <Link
      href={event.href}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition hover:border-brand-500 hover:shadow-md"
    >
      <div className="relative aspect-[2/1] overflow-hidden bg-brand-50">
        {event.poster ? (
          <Image
            src={event.poster.url}
            alt={event.poster.alt}
            fill
            unoptimized
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition group-hover:scale-[1.02]"
          />
        ) : (
          <DefaultArtwork className="h-full" />
        )}
        <div className="absolute start-3 top-3 flex min-w-16 flex-col items-center rounded-xl bg-white px-3 py-2 text-center shadow-md">
          <span className="text-xs font-semibold text-brand-500 uppercase">{event.dateBlock.month}</span>
          <span className="text-2xl leading-tight font-bold text-brand-900">{event.dateBlock.day}</span>
          <span className="text-xs text-neutral-500">{event.dateBlock.weekday}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5" lang={event.lang} dir={event.dir}>
        <h2 className="text-lg font-semibold text-neutral-900 group-hover:text-brand-700">{event.title}</h2>
        <p className="text-sm text-neutral-600">{event.time}</p>
        <p className="flex items-start gap-1.5 text-sm text-neutral-700">
          <MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
          {event.location}
        </p>
        {event.summary && <p className="mt-1 text-[15px] text-neutral-600">{event.summary}</p>}
      </div>
    </Link>
  );
}
