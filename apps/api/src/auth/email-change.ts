import { isAdminLocale } from "@scci/shared";
import { writeAudit } from "../audit/audit.js";
import type { Db } from "../lib/db.js";
import { newId } from "../lib/id.js";
import { hashToken, newToken } from "../lib/tokens.js";
import type { Mailer } from "../mail/mailer.js";
import { render, templates } from "../mail/templates.js";

/**
 * Changing an account's email (PRD-0004 §9, §10): a confirmation link goes to the new address;
 * the change applies only when it is opened, and the old address is then told.
 * Used by the account owner (settings) and by administrators (account recovery).
 */

const TTL_MS = 24 * 3600 * 1000;
const IDENTIFIER = "email-change:";

export class EmailInUseError extends Error {}

export async function requestEmailChange(
  db: Db,
  mailer: Mailer,
  adminOrigin: string,
  input: { userId: string; newEmail: string; requestedBy: { id: string; label: string }; ip?: string | null },
): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: input.userId } });
  if (await db.user.findUnique({ where: { email: input.newEmail }, select: { id: true } }))
    throw new EmailInUseError();

  const { token, hash } = newToken();
  await db.$transaction(async (tx) => {
    // One pending change per account: a new request replaces the previous one.
    await tx.verification.deleteMany({
      where: { identifier: { startsWith: IDENTIFIER }, value: { contains: `"userId":"${user.id}"` } },
    });
    await tx.verification.create({
      data: {
        id: newId(),
        identifier: IDENTIFIER + hash,
        value: JSON.stringify({ userId: user.id, newEmail: input.newEmail }),
        expiresAt: new Date(Date.now() + TTL_MS),
      },
    });
    await writeAudit(tx, {
      action: "user.email_change_requested",
      actorId: input.requestedBy.id,
      actorLabel: input.requestedBy.label,
      targetType: "user",
      targetId: user.id,
      ip: input.ip,
    });
  });

  const locale = isAdminLocale(user.locale) ? user.locale : "zh-Hans";
  const url = `${adminOrigin}/confirm-email?token=${encodeURIComponent(token)}`;
  await mailer({ to: input.newEmail, ...render(locale, templates.confirmNewEmail(locale, { url })) });
}

/** Applies a confirmed change. Returns false for an unknown or expired link. */
export async function confirmEmailChange(
  db: Db,
  mailer: Mailer,
  token: string,
  ip?: string | null,
): Promise<boolean> {
  const record = await db.verification.findFirst({ where: { identifier: IDENTIFIER + hashToken(token) } });
  if (!record || record.expiresAt < new Date()) return false;
  const { userId, newEmail } = JSON.parse(record.value) as { userId: string; newEmail: string };
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.banned) return false;

  try {
    await db.$transaction(async (tx) => {
      await tx.verification.delete({ where: { id: record.id } });
      await tx.user.update({ where: { id: userId }, data: { email: newEmail, emailVerified: true } });
      // Signed-in devices are signed out: the email is the second sign-in factor.
      await tx.session.deleteMany({ where: { userId } });
      await writeAudit(tx, {
        action: "user.email_changed",
        actorId: userId,
        actorLabel: user.name,
        targetType: "user",
        targetId: userId,
        changedFields: ["email"],
        ip,
      });
    });
  } catch {
    return false; // e.g. the new address was taken in the meantime
  }

  const locale = isAdminLocale(user.locale) ? user.locale : "zh-Hans";
  await mailer({ to: user.email, ...render(locale, templates.emailChanged(locale, { newEmail })) });
  return true;
}
