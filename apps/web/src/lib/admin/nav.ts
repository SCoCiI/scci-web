import type { Permission } from "@scci/shared";
import { LayoutDashboard, type LucideIcon } from "lucide-react";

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

export const ADMIN_NAV: AdminNavItem[] = [{ href: "/", label: "dashboard", icon: LayoutDashboard }];

export const visibleNav = (permissions: readonly Permission[]) =>
  ADMIN_NAV.filter((item) => !item.permission || permissions.includes(item.permission));
