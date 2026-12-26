import { redirect } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { UsersPage } from "@/components/admin/users-page";
import { getAdminUser } from "@/lib/admin/session";

export default async function Users() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("user:invite") && !user.permissions.includes("user:disable")) {
    return <Forbidden locale={user.locale} />;
  }
  return <UsersPage me={{ id: user.id, role: user.role, permissions: user.permissions }} />;
}
