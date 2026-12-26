import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { TokenAction } from "@/components/subscription/token-action";
import { isFeatureVisible } from "@/lib/flags";

// Confirmation link from the email (PRD-0007 §2.2): confirmed only after a click.
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "confirmSubscription" });
  return { title: t("title"), robots: { index: false } };
}

export default async function ConfirmSubscriptionPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isFeatureVisible("subscription"))) notFound();
  const t = await getTranslations("confirmSubscription");
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 mb-8 text-lg text-neutral-600">{t("intro")}</p>
      <Suspense>
        <TokenAction
          endpoint="/api/public/subscription/confirm"
          param="token"
          button={t("button")}
          busyLabel={t("busy")}
          error={t("error")}
          done={
            <>
              <p className="text-xl font-semibold text-brand-900">{t("success")}</p>
              <h2 className="mt-6 font-semibold text-neutral-900">{t("howTo")}</h2>
              <ul className="mt-2 list-disc space-y-1.5 ps-6 text-neutral-700">
                <li>{t("unsubLink")}</li>
                <li>{t("unsubButton")}</li>
                <li>{t("unsubSpam")}</li>
              </ul>
            </>
          }
          invalid={
            <>
              <p className="text-lg text-neutral-800">{t("invalid")}</p>
              <Link
                href="/subscribe"
                className="mt-4 inline-block font-medium text-brand-700 underline underline-offset-2"
              >
                {t("again")}
              </Link>
            </>
          }
        />
      </Suspense>
    </section>
  );
}
