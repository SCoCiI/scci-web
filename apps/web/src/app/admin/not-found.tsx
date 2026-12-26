import Link from "next/link";
import { adminTranslator } from "@/lib/admin/messages";
import { getAdminLocale } from "@/lib/admin/session";

export default async function AdminNotFound() {
  const t = await adminTranslator(await getAdminLocale(), "notFound");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <p className="bg-brand-gradient bg-clip-text text-7xl font-bold text-transparent">404</p>
      <h1 className="mt-4 text-xl font-bold text-brand-900">{t("title")}</h1>
      <Link href="/" className="mt-6 font-medium text-brand-700 hover:underline">
        {t("back")}
      </Link>
    </div>
  );
}
