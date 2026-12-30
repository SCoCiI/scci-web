import { redirect } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { IncidentDetail } from "@/components/admin/incidents/incident-detail";
import { getAdminUser } from "@/lib/admin/session";

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("incident:read")) return <Forbidden locale={user.locale} />;
  const { id } = await params;
  return (
    <IncidentDetail
      id={id}
      canEdit={user.permissions.includes("incident:write")}
      canDelete={user.permissions.includes("incident:delete")}
    />
  );
}
