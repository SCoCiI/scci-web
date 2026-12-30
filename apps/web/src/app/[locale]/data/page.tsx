import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { DataTabs } from "@/components/data/data-tabs";
import { RecordsTab } from "@/components/data/records-tab";
import { Link } from "@/i18n/navigation";
import { isFeatureVisible } from "@/lib/flags";

// P14 Data (docs/prd/0010-data.md, SPEC-0008 §8). "Our records" is behind the "dataRecords" flag;
// the CSO tab comes later. With no tab visible, the page does not exist.
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "data" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: t("title"),
    description: t("description"),
    alternates: {
      canonical: `/${prefix}/data`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/data`])),
    },
    openGraph: { title: t("title"), description: t("description") },
  };
}

export default async function DataPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const records = await isFeatureVisible("dataRecords");
  if (!records) notFound();
  const t = await getTranslations("data");

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <DataTabs tabs={[{ key: "records", label: t("tabs.records") }]} />
      <div className="mt-6 max-w-3xl space-y-3 text-neutral-700">
        <p>{t("intro")}</p>
        <p>
          {/* The help page (P6) is not built yet; until then this goes to Contact (SPEC-0008 §8.4). */}
          <Link href="/contact" className="font-medium text-brand-700 underline underline-offset-2">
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
