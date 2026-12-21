import { useTranslations } from "next-intl";
import { Mail, Phone } from "lucide-react";
import { InstagramIcon } from "./icons/instagram-icon";
import { Link } from "@/i18n/navigation";
import { ORG } from "@/lib/site";

// docs/prd/0001-site-shell.md §4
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

        <div className="mt-10 grid gap-10 md:grid-cols-3">
          <div>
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

          <div>
            <h2 className="text-sm font-semibold tracking-wider text-white/70 uppercase">
              {t("contactHeading")}
            </h2>
            <ul className="mt-3 space-y-2">
              <li>
                <a
                  href={`mailto:${ORG.email}`}
                  className="inline-flex min-h-11 items-center gap-2 break-all hover:underline"
                >
                  <Mail className="size-4 shrink-0" aria-hidden />
                  {ORG.email}
                </a>
              </li>
              <li>
                <a
                  href={ORG.instagram.url}
                  rel="noopener noreferrer"
                  target="_blank"
                  className="inline-flex min-h-11 items-center gap-2 break-all hover:underline"
                >
                  <InstagramIcon className="size-4 shrink-0" />
                  {ORG.instagram.handle}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold tracking-wider text-white/70 uppercase">
              {t("linksHeading")}
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 md:grid-cols-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex min-h-11 items-center hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-10 border-t border-white/20 pt-6 text-sm text-white/70">
          {t("copyright", { year })}
        </p>
      </div>
    </footer>
  );
}
