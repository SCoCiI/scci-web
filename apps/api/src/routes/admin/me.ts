import type { FastifyPluginAsync } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { requireUser } from "../../auth/session.js";

/** The signed-in user, role, permissions and interface language (SPEC-0003 §7). */
export const meRoutes: FastifyPluginAsync<{ auth: Auth }> = async (app, { auth }) => {
  app.get("/api/admin/me", { preHandler: requireUser(auth) }, async (request) => {
    const { id, name, email, role, locale, permissions } = request.currentUser!;
    return { id, name, email, role, locale, permissions };
  });
};
