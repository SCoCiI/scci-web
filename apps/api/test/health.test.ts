import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createDb } from "../src/lib/db.js";
import { config, db, testApp } from "./helpers.js";

afterAll(() => db.$disconnect());

describe("GET /api/health", () => {
  it("reports ok when the database is reachable", async () => {
    const { app } = await testApp();
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
    await app.close();
  });

  it("reports 503 when the database is unreachable", async () => {
    const broken = createDb("mysql://nobody:wrong@127.0.0.1:1/none");
    const { app } = await buildApp({
      config,
      db: broken,
      logger: false,
      mailer: async () => {},
      isBreached: async () => false,
      verifyTurnstile: async () => true,
    });
    const started = Date.now();
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(Date.now() - started).toBeLessThan(3000);
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe("DATABASE_UNAVAILABLE");
    await app.close();
    // Not awaited: the driver keeps retrying the unreachable server for several seconds.
    void broken.$disconnect();
  });
});
