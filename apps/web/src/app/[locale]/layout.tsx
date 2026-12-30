import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { routing } from "@/i18n/routing";
import { notoSans } from "@/lib/fonts";
import { ORG } from "@/lib/site";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StagingBanner } from "@/components/staging-banner";
import { PreviewBanner } from "@/components/preview-banner";
import { getPreviewStatus, isFeatureVisible } from "@/lib/flags";
import { visibleNav } from "@/lib/nav";
import { hiddenNavHrefs } from "@/lib/nav-visibility";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  const info = getLocaleInfo(locale);
  return {
    metadataBase: new URL(ORG.siteUrl),
    title: { default: t("siteName"), template: `%s · ${t("siteName")}` },
    description: t("description"),
    alternates: {
      canonical: `/${info?.prefix ?? locale}`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}`])),
    },
    openGraph: {
      siteName: t("siteName"),
      title: t("siteName"),
      description: t("description"),
      images: [{ url: "/brand/og-default.png", width: 1200, height: 630 }],
      type: "website",
    },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations("a11y");
  const dir = getLocaleInfo(locale)?.dir ?? "ltr";
  // Feature flags (SPEC-0005 §6.2): decided on the server, so a hidden feature is not in the HTML.
  const [previewStatus, showSubscribe, hidden] = await Promise.all([
    getPreviewStatus(),
    isFeatureVisible("subscription"),
    hiddenNavHrefs(),
  ]);

  return (
    <html lang={locale} dir={dir} className={notoSans.variable}>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow"
          >
            {t("skipToContent")}
          </a>
          <StagingBanner />
          <PreviewBanner status={previewStatus} />
          <SiteHeader showSubscribe={showSubscribe} nav={visibleNav(hidden)} />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
