import { useTranslations } from "next-intl";
import { Phone } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { ORG } from "@/lib/site";

// docs/prd/0001-site-shell.md §4; the contact details live on the contact page (PRD-0008 §5).
export function SiteFooter() {
  const t = useTranslations("footer");
  const nav = useTranslations("nav");
  const year = new Date().getFullYear();

  const links = [
    { href: "/declaration", label: nav("declaration") },
    { href: "/contact", label: nav("contact") },
    { href: "/privacy", label: t("privacy") },
    { href: "/terms", label: t("terms") },
  ];

  return (
    <footer className="mt-16 bg-brand-700 text-white">
      <div className="h-1 bg-brand-gradient" aria-hidden />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="note"
          className="flex items-start gap-3 rounded-xl bg-white/10 p-4 text-[15px] leading-relaxed ring-1 ring-white/20"
        >
          <Phone className="mt-0.5 size-5 shrink-0 text-yellow" aria-hidden />
          <p>{t("emergency")}</p>
        </div>

        {/* Names on the left at their own width; the links centred in the space that is left. */}
        <div className="mt-10 flex flex-col gap-10 md:flex-row md:items-start">
          <div className="md:shrink-0">
            <p lang="ga" className="font-semibold">
              {ORG.names.ga}
            </p>
            <p lang="en" className="mt-1 text-white/85">
              {ORG.names.en}
            </p>
            <p lang="zh-Hans" className="mt-1 text-white/85">
              {ORG.names.zh}
            </p>
          </div>

          {/* No visible heading; screen readers still hear the group's name. Two columns everywhere. */}
          <nav aria-label={t("linksHeading")} className="md:flex md:flex-1 md:justify-center">
            <ul className="grid w-fit grid-cols-2 gap-x-12">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex min-h-11 items-center hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <p className="mt-10 border-t border-white/20 pt-6 text-sm text-white/70">
          {t("copyright", { year })}
        </p>
      </div>
    </footer>
  );
}
