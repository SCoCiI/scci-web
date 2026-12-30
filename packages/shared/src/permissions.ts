import { ADMIN_LOCALES } from "./locales";

/**
 * Back-office roles and permissions (docs/prd/README.md §2, ADR-0007 §5).
 * The single source of truth: the API enforces it, the admin UI uses it to show or hide entries.
 * Changing it requires a pull request.
 */

export const ROLES = ["volunteer", "admin", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "event:manage",
  "event:publish",
  "incident:read",
  "incident:write",
  "incident:delete",
  "incident:export",
  "incident:categories",
  "user:invite",
  "user:disable",
  "admin:appoint",
  "email:send",
  "audit:read",
  "flag:manage",
  "dashboard:view",
  "subscriber:stats",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const VOLUNTEER: readonly Permission[] = [
  "event:manage",
  "incident:read",
  "incident:write",
  "dashboard:view",
];

const ADMIN: readonly Permission[] = [
  ...VOLUNTEER,
  "event:publish",
  "incident:delete",
  "incident:export",
  "incident:categories",
  "user:invite",
  "user:disable",
  "email:send",
  "audit:read",
  "flag:manage",
  "subscriber:stats",
];

export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  volunteer: VOLUNTEER,
  admin: ADMIN,
  super_admin: [...ADMIN, "admin:appoint"],
};

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

export function hasPermission(role: unknown, permission: Permission): boolean {
  return isRole(role) && ROLE_PERMISSIONS[role].includes(permission);
}

/** Back-office interface and email languages (docs/prd/README.md §4). */
export type AdminLocale = (typeof ADMIN_LOCALES)[number];
export const DEFAULT_ADMIN_LOCALE: AdminLocale = "zh-Hans";
export const isAdminLocale = (value: unknown): value is AdminLocale =>
  ADMIN_LOCALES.includes(value as AdminLocale);
