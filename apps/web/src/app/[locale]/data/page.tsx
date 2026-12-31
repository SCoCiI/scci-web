import { redirect } from "next/navigation";
import { getLocaleInfo } from "@scci/shared";
import { isFeatureVisible } from "@/lib/flags";

// /data leads to community reports when they are visible, otherwise to the official statistics
// (PRD-0010 §3.0, SPEC-0009 §8.1).
export default async function DataIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  redirect(`/${prefix}/data/${(await isFeatureVisible("dataRecords")) ? "reports" : "statistics"}`);
}
