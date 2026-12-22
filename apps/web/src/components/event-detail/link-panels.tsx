import { useTranslations } from "next-intl";
import { Archive, ArrowUpRight, Clock, Megaphone, Newspaper } from "lucide-react";
import type { DetailLink } from "@/lib/event-detail";

function Panel({ title, icon: Icon, links }: { title: string; icon: typeof Newspaper; links: DetailLink[] }) {
  const t = useTranslations("eventDetail");
  return (
    <section className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <div className="h-1 bg-brand-gradient" aria-hidden />
      <div className="p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wider text-brand-700 uppercase">
          <Icon className="size-4 text-brand-500" aria-hidden />
          {title}
        </h2>
        <ul className="mt-4 space-y-3">
          {links.map((link) => (
            <li key={link.title}>
              {link.href ? (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group -m-2 flex items-start justify-between gap-3 rounded-lg p-2 transition hover:bg-brand-50"
                >
                  <span>
                    <span className="block text-[15px] leading-snug font-medium text-neutral-800 group-hover:text-brand-700">
                      {link.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-neutral-500">
                      {link.source}
                      {link.note && ` · ${link.note}`}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="mt-0.5 size-4 shrink-0 text-neutral-400 group-hover:text-brand-500 rtl:-scale-x-100"
                    aria-label={t("newTab")}
                  />
                </a>
              ) : (
                <div className="-m-2 flex items-start justify-between gap-3 p-2">
                  <span>
                    <span className="block text-[15px] leading-snug text-neutral-500">{link.title}</span>
                    <span className="mt-0.5 block text-xs text-neutral-400">{link.source}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500">
                    <Clock className="size-3" aria-hidden />
                    {t("inProgress")}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Press, social media and archive boxes at the top of a detail page. */
export function LinkPanels({
  media,
  social,
  archive,
}: {
  media: DetailLink[];
  social: DetailLink[];
  archive: DetailLink[];
}) {
  const t = useTranslations("eventDetail");
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Panel title={t("media")} icon={Newspaper} links={media} />
      <Panel title={t("social")} icon={Megaphone} links={social} />
      <Panel title={t("archive")} icon={Archive} links={archive} />
    </div>
  );
}
