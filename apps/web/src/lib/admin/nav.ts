import type { Permission } from "@scci/shared";
import {
  CalendarDays,
  LayoutDashboard,
  Mail,
  ScrollText,
  ShieldAlert,
  ToggleRight,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Back-office menu (PRD-0004 §12). Entries without a permission are shown to every signed-in
 * user; the rest only to users holding the permission. Later features add their entries here.
 * Settings and sign-out live in the user menu in the header.
 */
export interface AdminNavItem {
  href: string;
  /** Key under "nav" in messages/admin/*.json */
  label: "dashboard" | "events" | "incidents" | "pushes" | "users" | "auditLogs" | "flags";
  icon: LucideIcon;
  permission?: Permission;
}

export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/", label: "dashboard", icon: LayoutDashboard },
  { href: "/events", label: "events", icon: CalendarDays, permission: "event:manage" },
  { href: "/incidents", label: "incidents", icon: ShieldAlert, permission: "incident:read" },
  { href: "/pushes", label: "pushes", icon: Mail, permission: "email:send" },
  { href: "/users", label: "users", icon: Users, permission: "user:invite" },
  { href: "/audit-logs", label: "auditLogs", icon: ScrollText, permission: "audit:read" },
  { href: "/flags", label: "flags", icon: ToggleRight, permission: "flag:manage" },
];

export const visibleNav = (permissions: readonly Permission[]) =>
  ADMIN_NAV.filter((item) => !item.permission || permissions.includes(item.permission));
