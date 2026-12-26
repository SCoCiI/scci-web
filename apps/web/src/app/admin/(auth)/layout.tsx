import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AuthFrame } from "@/components/admin/auth-frame";
import { getAdminUser } from "@/lib/admin/session";

/** Pages used before signing in; signed-in users go to the dashboard. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await getAdminUser()) redirect("/");
  return <AuthFrame>{children}</AuthFrame>;
}
