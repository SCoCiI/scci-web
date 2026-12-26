import type { Permission } from "@scci/shared";
import { LayoutDashboard, ScrollText, Settings, Users, type LucideIcon } from "lucide-react";

/**
 * Back-office menu (PRD-0004 §12). Entries without a permission are shown to every signed-in
 * user; the rest only to users holding the permission. Later features add their entries here.
 */
export interface AdminNavItem {
  href: string;
  /** Key under "nav" in messages/admin/*.json */
  label: "dashboard" | "users" | "auditLogs" | "settings";
  icon: LucideIcon;
  permission?: Permission;
}

export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/", label: "dashboard", icon: LayoutDashboard },
  { href: "/users", label: "users", icon: Users, permission: "user:invite" },
  { href: "/audit-logs", label: "auditLogs", icon: ScrollText, permission: "audit:read" },
  { href: "/settings", label: "settings", icon: Settings },
];

export const visibleNav = (permissions: readonly Permission[]) =>
  ADMIN_NAV.filter((item) => !item.permission || permissions.includes(item.permission));
