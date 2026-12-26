import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EventsPage } from "@/components/admin/events/events-page";
import { Forbidden } from "@/components/admin/forbidden";
import { getAdminUser } from "@/lib/admin/session";

export default async function Events() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("event:manage")) return <Forbidden locale={user.locale} />;
  return (
    <Suspense>
      <EventsPage permissions={user.permissions} />
    </Suspense>
  );
}
