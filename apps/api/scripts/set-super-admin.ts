// Grants or revokes Super Admin (SPEC-0003 §12). Super Admin cannot be changed in the back office.
// Usage: set-super-admin grant|revoke <email> --operator <name>
import { writeAudit } from "../src/audit/audit.js";
import { fail, maintenanceContext } from "./maintenance.js";

const { db, positionals, actorLabel } = maintenanceContext();
const [mode, email] = positionals;
if ((mode !== "grant" && mode !== "revoke") || !email)
  fail("usage: set-super-admin grant|revoke <email> --operator <name>");

try {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user) fail(`no account for ${email}`);
  if (
    mode === "revoke" &&
    (await db.user.count({ where: { role: "super_admin" } })) <= 1 &&
    user.role === "super_admin"
  ) {
    fail("refusing to revoke the last Super Admin");
  }
  const role = mode === "grant" ? "super_admin" : "admin";
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { role } });
    await tx.session.deleteMany({ where: { userId: user.id } }); // new role applies at next sign-in
    await writeAudit(tx, {
      action: "user.role_changed",
      actorLabel,
      targetType: "user",
      targetId: user.id,
      changedFields: ["role"],
    });
  });
  console.log(`${email} is now ${role}`);
} finally {
  await db.$disconnect();
}
