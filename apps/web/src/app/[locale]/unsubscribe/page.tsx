import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { TokenAction } from "@/components/subscription/token-action";
import { isFeatureVisible } from "@/lib/flags";

// P9 Unsubscribe (PRD-0007 §3): never behind the feature flag; acts only after a click.
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ t?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "unsubscribe" });
  return { title: t("title"), robots: { index: false } };
}

export default async function UnsubscribePage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { t: token = "" } = await searchParams;
  const t = await getTranslations("unsubscribe");
  const canResubscribe = await isFeatureVisible("subscription");
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 mb-8 text-lg text-neutral-600">{t("intro")}</p>
      <TokenAction
        endpoint="/api/public/subscription/unsubscribe"
        token={token}
        button={t("button")}
        busyLabel={t("busy")}
        error={t("error")}
        done={
          <>
            <p className="text-xl font-semibold text-brand-900">{t("done")}</p>
            {canResubscribe && (
              <Link
                href="/subscribe"
                className="mt-4 inline-block font-medium text-brand-700 underline underline-offset-2"
              >
                {t("resubscribe")}
              </Link>
            )}
          </>
        }
        invalid={<p className="text-lg text-neutral-800">{t("invalid")}</p>}
      />
    </section>
  );
}
