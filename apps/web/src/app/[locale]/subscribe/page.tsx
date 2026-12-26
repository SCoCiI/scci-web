import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { defaultSubscriptionLocale } from "@scci/shared";
import { SubscribeForm } from "@/components/subscription/subscribe-form";
import { isFeatureVisible } from "@/lib/flags";

// P8 Email subscription (docs/prd/0007-email-subscription.md §2), behind the "subscription" flag.
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "subscribe" });
  return { title: t("title"), description: t("intro") };
}

export default async function SubscribePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isFeatureVisible("subscription"))) notFound();
  const t = await getTranslations("subscribe");
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 text-lg text-neutral-600">{t("intro")}</p>
      <ul className="mt-4 list-disc space-y-1 ps-6 text-neutral-700">
        <li>{t("what")}</li>
        <li>{t("frequency")}</li>
        <li>{t("anytime")}</li>
      </ul>
      <div className="mt-8">
        <SubscribeForm defaultLocale={defaultSubscriptionLocale(locale)} />
      </div>
    </section>
  );
}
