import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { RecordsTab } from "@/components/data/records-tab";
import { Link } from "@/i18n/navigation";
import { isFeatureVisible } from "@/lib/flags";

// Community reports (docs/prd/0010-data.md, SPEC-0008 §8): incidents SCCI volunteers recorded, by
// county or constituency. Behind the "dataRecords" flag.
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "data" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: t("tabs.records"),
    description: t("intro"),
    alternates: {
      canonical: `/${prefix}/data/reports`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/data/reports`])),
    },
    openGraph: { title: t("tabs.records"), description: t("intro") },
  };
}

export default async function ReportsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isFeatureVisible("dataRecords"))) notFound();
  const t = await getTranslations("data");
  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("tabs.records")}</h1>
      <div className="mt-6 max-w-3xl space-y-3 text-neutral-700">
        <p>{t("intro")}</p>
        <p>
          {/* To the help page (P6), SPEC-0008 §8.4. */}
          <Link href="/help" className="font-medium text-brand-700 underline underline-offset-2">
            {t("helpLink")}
          </Link>
        </p>
      </div>
      <div className="mt-8">
        <Suspense>
          <RecordsTab />
        </Suspense>
      </div>
    </section>
  );
}
