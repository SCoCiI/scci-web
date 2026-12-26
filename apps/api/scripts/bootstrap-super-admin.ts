// Creates the first Super Admin and emails the invitation (SPEC-0003 §12).
// Usage: bootstrap-super-admin <email> <name> --operator <name> [--locale zh-Hans|zh-Hant|en]
import { isAdminLocale } from "@scci/shared";
import { inviteUser } from "../src/auth/invitations.js";
import { createMailer } from "../src/mail/mailer.js";
import { fail, maintenanceContext } from "./maintenance.js";

const { db, values, positionals, actorLabel } = maintenanceContext({ locale: { type: "string" } });
const [email, name] = positionals;
if (!email || !name) fail("usage: bootstrap-super-admin <email> <name> --operator <name> [--locale zh-Hans]");
const locale = (values as { locale?: string }).locale ?? "zh-Hans";
if (!isAdminLocale(locale)) fail(`unknown locale: ${String(locale)}`);
const origin = process.env.ADMIN_ORIGIN ?? fail("ADMIN_ORIGIN is required");

try {
  if (await db.user.count({ where: { role: "super_admin" } })) {
    fail("a Super Admin already exists; use set-super-admin grant instead");
  }
  const mailer = createMailer({
    from: process.env.MAIL_FROM ?? "SCCI <no-reply@scci.ie>",
    smtpUrl: process.env.SMTP_URL,
    sesRegion: process.env.SES_REGION ?? "eu-west-1",
  });
  const { userId } = await inviteUser(db, mailer, origin, {
    email,
    name,
    locale,
    role: "super_admin",
    inviter: { id: null, label: actorLabel, displayName: "SCCI" },
  });
  console.log(`invited ${email} as Super Admin (user ${userId})`);
} finally {
  await db.$disconnect();
}
