import type { ReactNode } from "react";
import { AuthFrame } from "@/components/admin/auth-frame";

/** Pages that work whether or not the visitor is signed in (e.g. email confirmation). */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <AuthFrame>{children}</AuthFrame>;
}
