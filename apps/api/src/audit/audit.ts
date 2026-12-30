import type { Prisma } from "../generated/prisma/client.js";
import type { Db } from "../lib/db.js";
import { newId } from "../lib/id.js";

/** Audit actions (PRD-0004 §11). Values are stable identifiers stored in the database. */
export type AuditAction =
  | "auth.login.succeeded"
  | "auth.login.failed"
  | "auth.otp.sent"
  | "auth.otp.failed"
  | "auth.logout"
  | "auth.password.reset_requested"
  | "auth.password.reset"
  | "auth.password.changed"
  | "user.invited"
  | "user.invitation_resent"
  | "user.invitation_revoked"
  | "user.activated"
  | "user.disabled"
  | "user.enabled"
  | "user.sessions_revoked"
  | "user.email_change_requested"
  | "user.email_changed"
  | "user.role_changed"
  | "user.settings_changed"
  | "user.anonymized"
  | "audit.purged"
  | "event.created"
  | "event.updated"
  | "event.submitted"
  | "event.withdrawn"
  | "event.rejected"
  | "event.published"
  | "event.unpublished"
  | "event.republished"
  | "event.deleted"
  | "event.poster_changed"
  | "event.poster_removed"
  | "event.visibility_changed"
  | "event.exported"
  | "flag.changed"
  | "flag.preview_link_created"
  | "flag.preview_revoked"
  | "push.created"
  | "push.updated"
  | "push.deleted"
  | "push.test_sent"
  | "push.sent"
  | "incident.created"
  | "incident.updated"
  | "incident.deleted"
  | "incident.exported"
  | "incident_category.created"
  | "incident_category.renamed"
  | "incident_category.reordered"
  | "incident_category.deactivated"
  | "incident_category.activated"
  | "incident_category.merged"
  | "incident_category.deleted";

export interface AuditEntry {
  action: AuditAction;
  actorId?: string | null;
  actorLabel: string;
  targetType?:
    "user" | "invitation" | "audit_log" | "event" | "flag" | "push" | "incident" | "incident_category";
  targetId?: string | null;
  /** Field names only, never values (ADR-0004 §6). */
  changedFields?: string[];
  ip?: string | null;
  userAgent?: string | null;
}

type Client = Db | Prisma.TransactionClient;

/** Writes one audit record. Pass the transaction client to commit it with the business change. */
export async function writeAudit(db: Client, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      id: newId(),
      action: entry.action,
      actorId: entry.actorId ?? null,
      actorLabel: entry.actorLabel.slice(0, 120),
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      changedFields: entry.changedFields ?? undefined,
      ip: entry.ip?.slice(0, 45) ?? null,
      userAgent: entry.userAgent?.slice(0, 200) ?? null,
    },
  });
}

/** Label for actions without a signed-in user. */
export const ANONYMOUS = "anonymous";
