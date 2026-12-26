import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

// Shown when a preview link is invalid, expired or revoked (PRD-0006 §5).
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "previewExpired" });
  return { title: t("title"), robots: { index: false } };
}

export default async function PreviewExpiredPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("previewExpired");
  return (
    <section className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <h1 className="text-3xl font-bold text-brand-700">{t("title")}</h1>
      <p className="mt-4 text-lg text-neutral-600">{t("body")}</p>
      <Link href="/" className="mt-8 inline-block font-medium text-brand-700 underline underline-offset-2">
        {t("home")}
      </Link>
    </section>
  );
}
