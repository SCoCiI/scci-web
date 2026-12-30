import { redirect } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { IncidentForm } from "@/components/admin/incidents/incident-form";
import { getAdminUser } from "@/lib/admin/session";

export default async function EditIncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("incident:write")) return <Forbidden locale={user.locale} />;
  const { id } = await params;
  return <IncidentForm id={id} />;
}
