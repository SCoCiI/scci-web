import { redirect } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { PushEditor } from "@/components/admin/pushes/push-editor";
import { getAdminUser } from "@/lib/admin/session";

export default async function PushPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  if (!user.permissions.includes("email:send")) return <Forbidden locale={user.locale} />;
  const { id } = await params;
  return <PushEditor id={id} />;
}
