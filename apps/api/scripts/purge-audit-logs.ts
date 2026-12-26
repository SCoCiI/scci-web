// Deletes audit records older than three years (PRD-0004 §11, SPEC-0003 §12).
// Runs with the migration account: the application account cannot delete audit records.
// Usage: purge-audit-logs --operator <name>
import { writeAudit } from "../src/audit/audit.js";
import { maintenanceContext } from "./maintenance.js";

const { db, actorLabel } = maintenanceContext();
const cutoff = new Date();
cutoff.setFullYear(cutoff.getFullYear() - 3);

try {
  const { count } = await db.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
  await writeAudit(db, { action: "audit.purged", actorLabel, targetType: "audit_log" });
  console.log(`deleted ${count} audit records older than ${cutoff.toISOString()}`);
} finally {
  await db.$disconnect();
}
