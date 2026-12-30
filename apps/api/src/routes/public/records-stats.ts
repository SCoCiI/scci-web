import type { FastifyPluginAsync } from "fastify";
import { currentIrishYear, recordsStatsQuerySchema, type RecordsStats } from "@scci/shared";
import { requireFlag } from "../../flags/flags.js";
import type { Db } from "../../lib/db.js";
import { Limiter } from "../../lib/limiter.js";
import { parse, sendError } from "../admin/http.js";

/**
 * Counts of our incident records per county or constituency, for the public data page
 * (PRD-0010 §3–§4, SPEC-0008 §5). Only numbers leave here, never a field of a record. Browsers call
 * it directly and the numbers are live, so nothing is cached.
 */

const PER_MINUTE = 120;

export const recordsStatsRoutes: FastifyPluginAsync<{ db: Db; previewSecret?: string }> = async (
  app,
  { db, previewSecret },
) => {
  const limiter = new Limiter();
  const flag = requireFlag(db, previewSecret, "dataRecords");

  app.get("/api/public/records/stats", { preHandler: flag }, async (request, reply) => {
    const wait = limiter.hit(`records-stats:${request.ip}`, PER_MINUTE, 60);
    if (wait) return sendError(reply.header("retry-after", wait), 429, "RATE_LIMITED");
    const query = parse(reply, recordsStatsQuerySchema, request.query);
    if (!query) return;

    const where =
      query.year === "all"
        ? {}
        : {
            occurredOn: {
              gte: new Date(`${query.year}-01-01T00:00:00Z`),
              lt: new Date(`${query.year + 1}-01-01T00:00:00Z`),
            },
          };
    const groups = await db.incident.groupBy({ by: [query.by], where, _count: { _all: true } });
    const counts: Record<string, number> = {};
    for (const g of groups) counts[g[query.by]] = g._count._all;

    const yearRows = await db.$queryRaw<{ y: number | bigint }[]>`
      SELECT DISTINCT YEAR(occurredOn) AS y FROM incident`;
    const years = [...new Set([...yearRows.map((r) => Number(r.y)), currentIrishYear()])].sort(
      (a, b) => a - b,
    );

    const body: RecordsStats = {
      year: query.year,
      by: query.by,
      total: Object.values(counts).reduce((a, b) => a + b, 0),
      counts,
      years,
    };
    return reply.header("cache-control", "no-store").send(body);
  });
};
