import type { FastifyPluginAsync } from "fastify";
import { CSO_VIEW_TABLES, csoViewParamsSchema, type CsoViewResponse } from "@scci/shared";
import type { Db } from "../../lib/db.js";
import { Limiter } from "../../lib/limiter.js";
import { sendError } from "../admin/http.js";

/**
 * Stored CSO sections for the public data tab (SPEC-0009 §6). The web server reads them; the data
 * changes at most monthly, so responses may be cached for an hour.
 */

const PER_MINUTE = 120;

export const publicCsoRoutes: FastifyPluginAsync<{ db: Db }> = async (app, { db }) => {
  const limiter = new Limiter();

  app.get("/api/public/cso/:view", async (request, reply) => {
    const wait = limiter.hit(`cso:${request.ip}`, PER_MINUTE, 60);
    if (wait) return sendError(reply.header("retry-after", wait), 429, "RATE_LIMITED");
    const params = csoViewParamsSchema.safeParse(request.params);
    if (!params.success) return sendError(reply, 404, "NOT_FOUND");
    const { view } = params.data;
    const row = await db.csoView.findUnique({ where: { key: view } });
    if (!row?.data || !row.sourceUpdated || !row.fetchedAt) return sendError(reply, 404, "NOT_READY");
    const body: CsoViewResponse = {
      view,
      data: row.data as unknown as CsoViewResponse["data"],
      sourceUpdated: row.sourceUpdated.toISOString(),
      fetchedAt: row.fetchedAt.toISOString(),
      tables: CSO_VIEW_TABLES[view],
    };
    return reply.header("cache-control", "public, max-age=3600").send(body);
  });
};
