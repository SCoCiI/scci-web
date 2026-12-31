// Fills the CSO sections from the test fixtures, for the end-to-end tests of the public data tab
// (SPEC-0009 §10); they run without the monthly refresh and without the CSO.
// Usage: pnpm --filter @scci/api exec tsx --env-file-if-exists=../../.env test/seed-cso.ts
import { readFileSync } from "node:fs";
import { CSO_VIEWS } from "@scci/shared";
import { refreshView } from "../src/cso/refresh.js";
import { createDb } from "../src/lib/db.js";

const db = createDb(process.env.DATABASE_URL ?? "");
const log = { info() {}, warn: console.warn, error: console.error } as never;
const fetchTable = async (table: string) =>
  JSON.parse(readFileSync(new URL(`./fixtures/cso/${table}.json`, import.meta.url), "utf8")) as unknown;

try {
  for (const view of CSO_VIEWS) {
    const outcome = await refreshView(
      { db, fetchTable, log, mailer: async () => {}, pause: async () => {} },
      view,
    );
    if (outcome !== "ok") throw new Error(`${view}: ${outcome}`);
  }
} finally {
  await db.$disconnect();
}
