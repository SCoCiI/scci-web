import { redirect } from "next/navigation";
import { SettingsPage } from "@/components/admin/settings-page";
import { getAdminUser } from "@/lib/admin/session";

export default async function Settings() {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  return <SettingsPage me={{ name: user.name, email: user.email, locale: user.locale }} />;
}
