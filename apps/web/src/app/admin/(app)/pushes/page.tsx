import { redirect } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { PushesPage } from "@/components/admin/pushes/pushes-page";
import { getAdminUser } from "@/lib/admin/session";

export default async function Pushes() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("email:send")) return <Forbidden locale={user.locale} />;
  return <PushesPage />;
}
