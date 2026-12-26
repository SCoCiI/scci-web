import { parseArgs } from "node:util";
import { createDb } from "../src/lib/db.js";

/**
 * Shared set-up for maintenance scripts (SPEC-0003 §12). They run in the `migrate` container
 * with the migration account, and every action is written to the audit log with the operator.
 */
export function maintenanceContext(options: Record<string, { type: "string" | "boolean" }> = {}) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { operator: { type: "string" }, ...options },
  });
  const operator = values.operator;
  if (typeof operator !== "string" || !operator.trim()) {
    console.error("--operator <your name> is required");
    process.exit(2);
  }
  const url = process.env.DATABASE_MIGRATE_URL;
  if (!url) throw new Error("DATABASE_MIGRATE_URL is required");
  return {
    db: createDb(url),
    values,
    positionals,
    actorLabel: `maintenance-script:${operator.trim()}`,
  };
}

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
