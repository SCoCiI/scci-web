import { headers } from "next/headers";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { isAdminLocale } from "@scci/shared";
import { LanguageLinks } from "@/components/admin/language-links";
import { ADMIN_LOCALE_HEADER } from "@/lib/admin/locale";
import { adminTranslator } from "@/lib/admin/messages";
import { getAdminUser } from "@/lib/admin/session";

/** Pages used before signing in: centred card with logo and language links. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await getAdminUser()) redirect("/");
  const fromProxy = (await headers()).get(ADMIN_LOCALE_HEADER);
  const locale = isAdminLocale(fromProxy) ? fromProxy : "zh-Hans";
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
