import { redirect } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { CategoriesPage } from "@/components/admin/incidents/categories-page";
import { getAdminUser } from "@/lib/admin/session";

export default async function IncidentCategoriesPage() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("incident:categories")) return <Forbidden locale={user.locale} />;
  return <CategoriesPage />;
}
