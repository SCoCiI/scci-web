import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { getAdminUser, getPendingEventCount } from "@/lib/admin/session";

/** Every page in this group requires a signed-in user (SPEC-0003 §9.2). */
export default async function SignedInLayout({ children }: { children: ReactNode }) {
  const user = await getAdminUser();
  if (!user) redirect("/login");
  const pendingEvents = await getPendingEventCount(user);
  return (
    <AdminShell
      user={{ name: user.name, role: user.role, permissions: user.permissions }}
      badges={pendingEvents ? { "/events": pendingEvents } : undefined}
    >
      {children}
    </AdminShell>
  );
}
