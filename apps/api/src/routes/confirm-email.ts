import { confirmEmailSchema } from "@scci/shared";
import type { FastifyPluginAsync } from "fastify";
import { confirmEmailChange } from "../auth/email-change.js";
import type { Db } from "../lib/db.js";
import { Limiter } from "../lib/limiter.js";
import type { Mailer } from "../mail/mailer.js";
import { parse, sendError } from "./admin/http.js";

/** Confirmation link for a new email (PRD-0004 §9, §10). Works without signing in. */
export const confirmEmailRoutes: FastifyPluginAsync<{ db: Db; mailer: Mailer }> = async (
  app,
  { db, mailer },
) => {
  const limiter = new Limiter();
  app.post("/api/auth/confirm-email", async (request, reply) => {
    const wait = limiter.hit(`confirm-email:${request.ip}`, 20, 900);
    if (wait)
      return reply
        .code(429)
        .header("retry-after", wait)
        .send({ error: { code: "RATE_LIMITED", message: "Too many requests" } });
    const body = parse(reply, confirmEmailSchema, request.body);
    if (!body) return;
    if (!(await confirmEmailChange(db, mailer, body.token, request.ip)))
      return sendError(reply, 404, "INVALID_TOKEN");
    return { ok: true };
  });
};
