import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";

// P12 404 page (docs/prd/0001-site-shell.md §8). Rendered inside the full site shell.
export default function NotFoundPage() {
  const t = useTranslations("notFound");
  const nav = useTranslations("nav");

  const links = [
    { href: "/about", label: nav("aboutUs") },
    { href: "/events/upcoming", label: nav("upcoming") },
    { href: "/help", label: nav("help") },
    { href: "/contact", label: nav("contact") },
  ] as const;

  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center px-4 py-20 text-center sm:py-28">
      <p
        className="bg-brand-gradient bg-clip-text text-8xl font-bold tracking-tight text-transparent sm:text-9xl"
        aria-hidden
      >
        404
      </p>
      <h1 className="mt-6 text-2xl font-bold text-brand-700 sm:text-3xl">{t("title")}</h1>
      <p className="mt-3 text-neutral-600">{t("description")}</p>

      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-700 px-6 font-medium text-white transition hover:bg-brand-900"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {t("backHome")}
      </Link>

      <div className="mt-12 w-full border-t border-neutral-200 pt-8">
        <p className="text-sm text-neutral-500">{t("explore")}</p>
        <ul className="mt-4 flex flex-wrap justify-center gap-3">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="inline-flex min-h-11 items-center rounded-full border border-brand-100 bg-brand-50 px-4 text-sm font-medium text-brand-700 transition hover:border-brand-500"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
