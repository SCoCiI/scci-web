import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { DataTabs } from "@/components/data/data-tabs";
import { PublicTab } from "@/components/data/public-tab";
import { RecordsTab } from "@/components/data/records-tab";
import { Link } from "@/i18n/navigation";
import { getCsoSections } from "@/lib/data/cso";
import { parseTab } from "@/lib/data/public-view";
import { isFeatureVisible } from "@/lib/flags";

// P14 Data (docs/prd/0010-data.md, docs/prd/0012-public-data.md; SPEC-0008 §8, SPEC-0009 §8).
// "Our records" is behind the "dataRecords" flag; "Public data" (CSO) is always there.
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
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

export default async function DataPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const records = await isFeatureVisible("dataRecords");
  const asked = (await searchParams).tab;
  const tab = parseTab(typeof asked === "string" ? asked : null, records);
  const t = await getTranslations("data");
  const tabs = [
    ...(records ? [{ key: "records", label: t("tabs.records") }] : []),
    { key: "public", label: t("tabs.public") },
  ];

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <DataTabs tabs={tabs} current={tab} />
      {tab === "records" ? (
        <>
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
        </>
      ) : (
        <div className="mt-6">
          <Suspense>
            <PublicTab sections={await getCsoSections()} rtl={getLocaleInfo(locale)?.dir === "rtl"} />
          </Suspense>
        </div>
      )}
    </section>
  );
}
