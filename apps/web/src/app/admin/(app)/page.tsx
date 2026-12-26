import { redirect } from "next/navigation";
import Link from "next/link";
import { adminTranslator } from "@/lib/admin/messages";
import { visibleNav } from "@/lib/admin/nav";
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
      <section aria-labelledby="shortcuts">
        <h2 id="shortcuts" className="mb-3 text-lg font-semibold text-neutral-900">
          {t("dashboard.shortcuts")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {visibleNav(user.permissions)
            .filter((item) => item.href !== "/")
            .map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex min-h-16 items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-5 font-medium text-neutral-800 hover:border-brand-500 hover:text-brand-700"
                >
                  <Icon className="size-5 text-brand-500" aria-hidden />
                  {t(`nav.${label}`)}
                </Link>
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}
