import { z } from "zod";
import { ADMIN_LOCALES } from "../locales";

/** Request bodies of the back-office API, shared by the forms and the API (ADR-0004 §4). */

const email = z.string().trim().toLowerCase().email().max(254);
const displayName = z.string().trim().min(1).max(50);
const locale = z.enum(ADMIN_LOCALES);

export const inviteSchema = z.object({ email, name: displayName, locale });
export type InviteInput = z.infer<typeof inviteSchema>;

export const updateProfileSchema = z
  .object({ name: displayName.optional(), locale: locale.optional() })
  .refine((v) => v.name !== undefined || v.locale !== undefined, "nothing to update");
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changeEmailSchema = z.object({ newEmail: email, currentPassword: z.string().min(1).max(1000) });
export const adminChangeEmailSchema = z.object({ newEmail: email });
export const confirmEmailSchema = z.object({ token: z.string().min(20).max(100) });

/** Super Admin is never assigned in the back office (ADR-0007 §5). */
export const setRoleSchema = z.object({ role: z.enum(["volunteer", "admin"]) });

export const USER_STATUSES = ["pending", "active", "disabled"] as const;
export type UserStatusFilter = (typeof USER_STATUSES)[number];

export const listUsersQuery = z.object({
  role: z.enum(["volunteer", "admin", "super_admin"]).optional(),
  status: z.enum(USER_STATUSES).optional(),
  cursor: z.string().max(36).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const listAuditQuery = z.object({
  actorId: z.string().max(36).optional(),
  action: z.string().max(64).optional(),
  targetId: z.string().max(36).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  cursor: z.string().max(36).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
