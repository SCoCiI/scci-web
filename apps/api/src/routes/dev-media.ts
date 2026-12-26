import type { FastifyPluginAsync } from "fastify";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { MEDIA_KEY } from "../media/store.js";

/**
 * Serves the local media directory in development and tests (SPEC-0004 §10.2). Registered only
 * when MEDIA_DRIVER=local; production images come from R2 at media.scci.ie.
 */
export const devMediaRoutes: FastifyPluginAsync<{ root: string }> = async (app, { root }) => {
  const base = resolve(root);
  app.get("/api/dev-media/*", async (request, reply) => {
    const key = (request.params as { "*": string })["*"];
    if (!MEDIA_KEY.test(key)) return reply.code(404).send();
    try {
      const data = await readFile(join(base, key));
      return reply
        .type("image/webp")
        .header("cache-control", "public, max-age=31536000, immutable")
        .send(data);
    } catch {
      return reply.code(404).send();
    }
  });
};
