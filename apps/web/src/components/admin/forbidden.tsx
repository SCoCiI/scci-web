import { adminTranslator } from "@/lib/admin/messages";
import type { AdminLocale } from "@scci/shared";

/** Shown when a signed-in user opens a page without the permission (PRD-0004 §3). */
export async function Forbidden({ locale }: { locale: AdminLocale }) {
  const t = await adminTranslator(locale, "forbidden");
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-6">
      <h1 className="text-xl font-bold text-brand-900">{t("title")}</h1>
      <p className="mt-2 text-sm text-neutral-600">{t("body")}</p>
    </div>
  );
}
