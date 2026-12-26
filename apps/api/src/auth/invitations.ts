import type { AdminLocale, Role } from "@scci/shared";
import { writeAudit } from "../audit/audit.js";
import type { Db } from "../lib/db.js";
import { newId } from "../lib/id.js";
import { newToken } from "../lib/tokens.js";
import type { Mailer } from "../mail/mailer.js";
import { render, templates } from "../mail/templates.js";

/** Invitations expire after 72 hours (PRD-0004 §5). */
export const INVITATION_TTL_MS = 72 * 3600 * 1000;

export class EmailInUseError extends Error {
  constructor() {
    super("email already in use");
  }
}

export interface InviteInput {
  email: string;
  name: string;
  locale: AdminLocale;
  /** New accounts are volunteers; only the bootstrap script creates a super admin. */
  role?: Role;
  inviter: { id: string | null; label: string; displayName: string };
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Creates a pending account and its invitation in one transaction with the audit record, then
 * sends the invitation email (SPEC-0003 §6.1).
 */
export async function inviteUser(
  db: Db,
  mailer: Mailer,
  adminOrigin: string,
  input: InviteInput,
): Promise<{ userId: string }> {
  const email = input.email.trim().toLowerCase();
  const { token, hash } = newToken();
  const userId = newId();

  await db.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { email }, select: { id: true } })) throw new EmailInUseError();
    await tx.user.create({
      data: {
        id: userId,
        email,
        name: input.name.trim(),
        locale: input.locale,
        role: input.role ?? "volunteer",
        status: "pending",
      },
    });
    await tx.invitation.create({
      data: {
        id: newId(),
        userId,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        invitedById: input.inviter.id,
      },
    });
    await writeAudit(tx, {
      action: "user.invited",
      actorId: input.inviter.id,
      actorLabel: input.inviter.label,
      targetType: "user",
      targetId: userId,
      ip: input.ip,
      userAgent: input.userAgent,
    });
  });

  const url = `${adminOrigin}/activate?token=${encodeURIComponent(token)}`;
  await mailer({
    to: email,
    ...render(
      input.locale,
      templates.invitation(input.locale, { name: input.name, inviter: input.inviter.displayName, url }),
    ),
  });
  return { userId };
}
