import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { IncidentsPage } from "@/components/admin/incidents/incidents-page";
import { getAdminUser } from "@/lib/admin/session";

export default async function Incidents() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("incident:read")) return <Forbidden locale={user.locale} />;
  return (
    <Suspense>
      <IncidentsPage permissions={user.permissions} />
    </Suspense>
  );
}
