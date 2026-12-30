// Prints a published event as JSON on standard output, for a custom past-event page
// (SPEC-0004 §12). Then, locally: pnpm --filter @scci/web event:scaffold <file.json>
// Usage: export-event --operator <name> <path>
import { writeAudit } from "../src/audit/audit.js";
import { exportEvent } from "../src/events/export.js";
import { fail, maintenanceContext } from "./maintenance.js";

const { db, positionals, actorLabel } = maintenanceContext();
const slug = positionals[0];
if (!slug) fail("usage: export-event --operator <name> <path>");

try {
  const result = await exportEvent(db, slug);
  if (!result.ok) {
    fail(result.reason === "not_found" ? `no event with path ${slug}` : `${slug} has never been published`);
  }
  await writeAudit(db, {
    action: "event.exported",
    actorLabel,
    targetType: "event",
    targetId: result.id,
  });
  process.stdout.write(`${JSON.stringify(result.event, null, 2)}\n`);
} finally {
  await db.$disconnect();
}
