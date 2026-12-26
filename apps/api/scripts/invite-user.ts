// Invites a volunteer from the command line (SPEC-0003 §12): for the end-to-end tests and for
// emergencies when nobody can use the back office. Always creates a volunteer.
// Usage: invite-user <email> <name> --operator <name> [--locale zh-Hans|zh-Hant|en]
import { isAdminLocale } from "@scci/shared";
import { inviteUser } from "../src/auth/invitations.js";
import { createMailer } from "../src/mail/mailer.js";
import { fail, maintenanceContext } from "./maintenance.js";

const { db, values, positionals, actorLabel } = maintenanceContext({ locale: { type: "string" } });
const [email, name] = positionals;
if (!email || !name) fail("usage: invite-user <email> <name> --operator <name> [--locale zh-Hans]");
const locale = (values as { locale?: string }).locale ?? "zh-Hans";
if (!isAdminLocale(locale)) fail(`unknown locale: ${String(locale)}`);
const origin = process.env.ADMIN_ORIGIN ?? fail("ADMIN_ORIGIN is required");

try {
  const mailer = createMailer({
    from: process.env.MAIL_FROM ?? "SCCI <no-reply@scci.ie>",
    smtpUrl: process.env.SMTP_URL,
    sesRegion: process.env.SES_REGION ?? "eu-west-1",
  });
  const { userId } = await inviteUser(db, mailer, origin, {
    email,
    name,
    locale,
    inviter: { id: null, label: actorLabel, displayName: "SCCI" },
  });
  console.log(`invited ${email} (user ${userId})`);
} finally {
  await db.$disconnect();
}
