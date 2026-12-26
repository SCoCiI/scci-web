import { redirect } from "next/navigation";
import { AuditPage } from "@/components/admin/audit-page";
import { Forbidden } from "@/components/admin/forbidden";
import { getAdminUser } from "@/lib/admin/session";

export default async function AuditLogs() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("audit:read")) return <Forbidden locale={user.locale} />;
  return <AuditPage />;
}
