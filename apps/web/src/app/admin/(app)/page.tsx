import { redirect } from "next/navigation";
import { adminTranslator } from "@/lib/admin/messages";
import { getAdminUser } from "@/lib/admin/session";

/** A0 dashboard: placeholder until statistics arrive (PRD-0004 §12). */
export default async function DashboardPage() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  const t = await adminTranslator(user.locale);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-900">{t("dashboard.title")}</h1>
      <section className="rounded-2xl border border-neutral-200 bg-white p-6">
        <p className="text-lg font-semibold text-neutral-900">
          {t("dashboard.welcome", { name: user.name })}
        </p>
        <p className="mt-1 text-sm text-neutral-600">
          {t("dashboard.role", { role: t(`roles.${user.role}`) })}
        </p>
        <p className="mt-4 text-sm text-neutral-500">{t("dashboard.comingSoon")}</p>
      </section>
    </div>
  );
}
