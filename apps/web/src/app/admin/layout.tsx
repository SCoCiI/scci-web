import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { notoSans } from "@/lib/fonts";
import { adminTranslator, loadAdminMessages } from "@/lib/admin/messages";
import { getAdminLocale } from "@/lib/admin/session";

// Rendered per request: depends on the session cookie (ADR-0002 §1).
export const dynamic = "force-dynamic";

const resolveLocale = getAdminLocale;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolveLocale();
  const t = await adminTranslator(locale, "meta");
  return {
    title: t("title"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** Back office root: own <html>, three interface languages (PRD-0004 §12). */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const locale = await resolveLocale();
  const messages = await loadAdminMessages(locale);
  return (
    <html lang={locale} className={notoSans.variable}>
      <body className="min-h-dvh bg-neutral-50">
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="Europe/Dublin">
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
