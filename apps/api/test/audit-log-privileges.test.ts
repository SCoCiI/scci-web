import { afterAll, describe, expect, it } from "vitest";
import { createDb } from "../src/lib/db.js";
import { newId } from "../src/lib/id.js";

// The application account must not be able to change or remove audit records (ADR-0004 §6).
const db = createDb(process.env.DATABASE_URL ?? "");
afterAll(() => db.$disconnect());

describe("audit_log is append-only for the application account", () => {
  const id = newId();

  it("can insert and read", async () => {
    await db.auditLog.create({ data: { id, actorLabel: "test", action: "test.inserted" } });
    const row = await db.auditLog.findUnique({ where: { id } });
    expect(row?.action).toBe("test.inserted");
  });

  it("cannot update", async () => {
    await expect(db.auditLog.update({ where: { id }, data: { action: "test.changed" } })).rejects.toThrow();
  });

  it("cannot delete", async () => {
    await expect(db.auditLog.delete({ where: { id } })).rejects.toThrow();
  });
});
