// Anonymises an account on request (PRD-0004 §4, SPEC-0003 §12): name and email are replaced,
// sessions and password removed, the ID kept so the audit log still refers to it.
// Usage: anonymize-user <email> --operator <name>
import { writeAudit } from "../src/audit/audit.js";
import { fail, maintenanceContext } from "./maintenance.js";

const { db, positionals, actorLabel } = maintenanceContext();
const [email] = positionals;
if (!email) fail("usage: anonymize-user <email> --operator <name>");

try {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user) fail(`no account for ${email}`);
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        name: "Anonymised",
        email: `anonymised-${user.id}@invalid`,
        image: null,
        banned: true,
        banReason: null,
        anonymizedAt: new Date(),
      },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.account.deleteMany({ where: { userId: user.id } });
    await tx.invitation.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAudit(tx, {
      action: "user.anonymized",
      actorLabel,
      targetType: "user",
      targetId: user.id,
      changedFields: ["name", "email", "banned"],
    });
  });
  console.log(`anonymised account ${user.id}`);
} finally {
  await db.$disconnect();
}
