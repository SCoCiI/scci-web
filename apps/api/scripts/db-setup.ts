// Creates the database and the two accounts, and keeps their passwords in sync with the
// environment. Idempotent; runs before every migration (SPEC-0003 §11.2).
import { APP_USER, DB_NAME, MIGRATE_USER, quoteId, requireEnv, rootConnection } from "./db-connection.js";

const migratePassword = requireEnv("DB_MIGRATE_PASSWORD");
const appPassword = requireEnv("DB_APP_PASSWORD");

const conn = await rootConnection();
try {
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS ${quoteId(DB_NAME)} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  for (const [user, password] of [
    [MIGRATE_USER, migratePassword],
    [APP_USER, appPassword],
  ] as const) {
    await conn.query(`CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?`, [user, password]);
    await conn.query(`ALTER USER ?@'%' IDENTIFIED BY ?`, [user, password]);
  }
  // Local only: `prisma migrate dev` needs an empty shadow database.
  if (process.env.SHADOW_DATABASE_URL) {
    const shadow = new URL(process.env.SHADOW_DATABASE_URL).pathname.slice(1);
    await conn.query(`CREATE DATABASE IF NOT EXISTS ${quoteId(shadow)}`);
  }
  // The migration account owns the schema. The application account's table grants are set
  // by db-grant after each migration.
  await conn.query(`GRANT ALL PRIVILEGES ON ${quoteId(DB_NAME)}.* TO ?@'%'`, [MIGRATE_USER]);
  console.log("database and accounts are ready");
} finally {
  await conn.end();
}
