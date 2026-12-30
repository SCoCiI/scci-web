import { redirect } from "next/navigation";
import { getLocaleInfo } from "@scci/shared";

// The official statistics open on their first tab (SPEC-0009 §8.1).
export default async function StatisticsIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${getLocaleInfo(locale)?.prefix ?? locale}/data/statistics/discrimination`);
}
