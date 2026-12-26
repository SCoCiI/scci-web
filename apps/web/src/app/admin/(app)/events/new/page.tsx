import { redirect } from "next/navigation";
import { NewEvent } from "@/components/admin/events/new-event";
import { Forbidden } from "@/components/admin/forbidden";
import { getAdminUser } from "@/lib/admin/session";

export default async function NewEventPage() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("event:manage")) return <Forbidden locale={user.locale} />;
  return <NewEvent />;
}
