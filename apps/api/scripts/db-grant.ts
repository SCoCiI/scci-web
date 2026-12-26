// Grants the application account access table by table, after each migration (SPEC-0003 §11.2).
// MySQL cannot subtract a table privilege from a database-wide grant, so every table is listed:
// audit_log is append-only (ADR-0004 §6); Prisma's own migration table is not granted at all.
import { APP_USER, DB_NAME, quoteId, rootConnection } from "./db-connection.js";

const APPEND_ONLY = new Set(["audit_log"]);
const HIDDEN = new Set(["_prisma_migrations"]);

const conn = await rootConnection();
try {
  const rows: { name: string }[] = await conn.query(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
    [DB_NAME],
  );
  await conn.query(`REVOKE ALL PRIVILEGES, GRANT OPTION FROM ?@'%'`, [APP_USER]);
  for (const { name } of rows) {
    if (HIDDEN.has(name)) continue;
    const privileges = APPEND_ONLY.has(name) ? "SELECT, INSERT" : "SELECT, INSERT, UPDATE, DELETE";
    await conn.query(`GRANT ${privileges} ON ${quoteId(DB_NAME)}.${quoteId(name)} TO ?@'%'`, [APP_USER]);
  }
  console.log(`granted ${APP_USER} access to ${rows.length - [...HIDDEN].length} tables`);
} finally {
  await conn.end();
}
