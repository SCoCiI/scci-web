import { redirect } from "next/navigation";
import { FlagsPage } from "@/components/admin/flags-page";
import { Forbidden } from "@/components/admin/forbidden";
import { getAdminUser } from "@/lib/admin/session";

export default async function Flags() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("flag:manage")) return <Forbidden locale={user.locale} />;
  return <FlagsPage />;
}
