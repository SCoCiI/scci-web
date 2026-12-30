import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { getLocaleInfo, PUBLIC_LOCALES, type CsoView } from "@scci/shared";
import { DataTabs } from "@/components/data/data-tabs";
import { StatisticsTabContent, type StatisticsTab } from "@/components/data/statistics";
import { getCsoView, type CsoSections } from "@/lib/data/cso";

// Official statistics (docs/prd/0012-public-data.md, SPEC-0009 §8): CSO data in three tabs, each
// with its own address. Always public.
const TABS: Record<StatisticsTab, CsoView[]> = {
  discrimination: ["discrimination"],
  crime: ["crime-trend", "crime-divisions"],
  population: ["asian-population"],
};
const isTab = (v: string): v is StatisticsTab => v in TABS;

type Props = { params: Promise<{ locale: string; tab: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, tab } = await params;
  if (!isTab(tab)) return {};
  const t = await getTranslations({ locale, namespace: "data" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  const title = `${t(`statistics.${tab}`)} · ${t("tabs.public")}`;
  return {
    title,
    description: t("public.intro"),
    alternates: {
      canonical: `/${prefix}/data/statistics/${tab}`,
      languages: Object.fromEntries(
        PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/data/statistics/${tab}`]),
      ),
    },
    openGraph: { title, description: t("public.intro") },
  };
}

export default async function StatisticsPage({ params }: Props) {
  const { locale, tab } = await params;
  if (!isTab(tab)) notFound();
  setRequestLocale(locale);
  // Rendered on request (from cached data), never at build time when there is no API.
  await connection();
  const t = await getTranslations("data");
  const loaded = await Promise.all(TABS[tab].map(async (v) => [v, await getCsoView(v)] as const));
  const sections = Object.fromEntries(loaded) as Partial<CsoSections>;
  const tabs = (Object.keys(TABS) as StatisticsTab[]).map((key) => ({
    key,
    label: t(`statistics.${key}`),
    href: `/data/statistics/${key}`,
  }));

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("tabs.public")}</h1>
      <p className="mt-4 max-w-3xl text-neutral-700">{t("public.intro")}</p>
      <DataTabs tabs={tabs} current={tab} label={t("tabs.public")} />
      <div className="mt-8">
        <Suspense>
          <StatisticsTabContent tab={tab} sections={sections} rtl={getLocaleInfo(locale)?.dir === "rtl"} />
        </Suspense>
      </div>
    </section>
  );
}
