import { redirect } from "next/navigation";
import { EventEditor } from "@/components/admin/events/event-editor";
import { Forbidden } from "@/components/admin/forbidden";
import { getAdminUser } from "@/lib/admin/session";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("event:manage")) return <Forbidden locale={user.locale} />;
  const { id } = await params;
  return <EventEditor id={id} me={{ id: user.id, permissions: user.permissions }} />;
}
