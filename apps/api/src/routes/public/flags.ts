import type { FastifyPluginAsync } from "fastify";
import { readFlags, readPreviewGeneration } from "../../flags/flags.js";
import type { Db } from "../../lib/db.js";

/** Flag states for the public site (SPEC-0005 §5.2). Next.js caches the answer. */
export const publicFlagsRoutes: FastifyPluginAsync<{ db: Db }> = async (app, { db }) => {
  app.get("/api/public/flags", async () => ({
    flags: await readFlags(db),
    previewGeneration: await readPreviewGeneration(db),
  }));
};
