import type { FastifyPluginAsync } from "fastify";
import type { Db } from "../lib/db.js";

const DB_CHECK_TIMEOUT_MS = 2000;

/** Liveness and database check for the container health check (SPEC-0003 §7). */
export const healthRoutes: FastifyPluginAsync<{ db: Db }> = async (app, { db }) => {
  // Polled every 30 s by Docker; only failures are worth logging.
  app.get("/api/health", { logLevel: "warn" }, async (_request, reply) => {
    let timer: NodeJS.Timeout | undefined;
    try {
      // The driver's own pool timeouts take several seconds; answer the health check sooner.
      await Promise.race([
        db.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("database check timed out")), DB_CHECK_TIMEOUT_MS);
        }),
      ]);
      return { status: "ok" };
    } catch (error) {
      app.log.error({ err: error }, "database health check failed");
      return reply
        .code(503)
        .send({ error: { code: "DATABASE_UNAVAILABLE", message: "database unavailable" } });
    } finally {
      clearTimeout(timer);
    }
  });
};
