import "server-only";
import { isAdminLocale, type AdminLocale, type Permission, type Role } from "@scci/shared";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { ADMIN_LOCALE_HEADER } from "./locale";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  locale: AdminLocale;
  permissions: Permission[];
}

/** Fastify on the Docker network (production) or locally (SPEC-0002 §5, SPEC-0003 §9.2). */
const apiUrl = () => process.env.API_INTERNAL_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;

/** The signed-in back-office user, or null. One API call per request. */
export const getAdminUser = cache(async (): Promise<AdminUser | null> => {
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const forwarded = await headers();
  const res = await fetch(`${apiUrl()}/api/admin/me`, {
    headers: {
      cookie,
      "user-agent": forwarded.get("user-agent") ?? "",
      "x-real-ip": forwarded.get("x-real-ip") ?? "",
    },
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as AdminUser;
});

/** Events waiting for review, for the menu badge (SPEC-0004 §8.1). Null when not allowed. */
export async function getPendingEventCount(user: AdminUser): Promise<number | null> {
  if (!user.permissions.includes("event:publish")) return null;
  const res = await fetch(`${apiUrl()}/api/admin/events/pending-count`, {
    headers: { cookie: (await cookies()).toString() },
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json()) as { count: number }).count;
}

/** The back-office language for this request: the account's, or the pre-sign-in choice. */
export async function getAdminLocale(): Promise<AdminLocale> {
  const user = await getAdminUser();
  if (user) return user.locale;
  const fromProxy = (await headers()).get(ADMIN_LOCALE_HEADER);
  return isAdminLocale(fromProxy) ? fromProxy : "zh-Hans";
}
