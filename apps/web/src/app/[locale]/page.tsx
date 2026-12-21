import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { use } from "react";
import { ORG } from "@/lib/site";

// Placeholder home page so the site shell can be reviewed. Real content: PRD P1 (pending).
export default function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("home");

  return (
    <section className="relative overflow-hidden">
      <div className="bg-brand-gradient absolute inset-x-0 top-0 h-64 opacity-15" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <p className="text-sm font-medium tracking-wide text-brand-500">{ORG.names.ga}</p>
        <h1 className="mt-3 max-w-3xl text-3xl leading-tight font-bold text-brand-700 sm:text-5xl">
          {t("tagline")}
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-neutral-600">{t("underConstruction")}</p>
      </div>
    </section>
  );
}
