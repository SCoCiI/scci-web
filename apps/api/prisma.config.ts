// Prisma CLI configuration (SPEC-0003 §3). Migrations run with the migration account.
import { defineConfig } from "prisma/config";

// Local development keeps its settings in the repository-root .env (SPEC-0003 §10).
try {
  process.loadEnvFile(new URL("../../.env", import.meta.url));
} catch {
  // No .env file: the environment is provided by the container or CI.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DATABASE_MIGRATE_URL ?? "",
    // Only `prisma migrate dev` (local) needs a shadow database.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
