import Image from "next/image";
import { Suspense, type ReactNode } from "react";
import { LanguageLinks } from "@/components/admin/language-links";
import { adminTranslator } from "@/lib/admin/messages";
import { getAdminLocale } from "@/lib/admin/session";

/** Centred card with logo and language links, for pages used without the menu. */
export async function AuthFrame({ children }: { children: ReactNode }) {
  const locale = await getAdminLocale();
  const t = await adminTranslator(locale, "common");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <Image src="/brand/logo-mark.png" alt="" width={44} height={44} className="rounded-md" priority />
          <div className="text-start">
            <p className="text-sm font-semibold text-brand-700">{t("orgName")}</p>
            <p className="text-xs text-neutral-500">{t("backOffice")}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8">{children}</div>
        <Suspense>
          <LanguageLinks current={locale} label={t("language")} />
        </Suspense>
      </div>
    </div>
  );
}
