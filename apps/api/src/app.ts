import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import { createAuth, type Auth } from "./auth/auth.js";
import type { BreachChecker } from "./auth/password.js";
import type { TurnstileVerifier } from "./auth/turnstile.js";
import type { Config } from "./config.js";
import type { Db } from "./lib/db.js";
import type { Mailer } from "./mail/mailer.js";
import { activateRoutes } from "./routes/activate.js";
import { auditRoutes } from "./routes/admin/audit-logs.js";
import { meRoutes } from "./routes/admin/me.js";
import { usersRoutes } from "./routes/admin/users.js";
import { confirmEmailRoutes } from "./routes/confirm-email.js";
import { authRoutes } from "./routes/auth.js";
import { healthRoutes } from "./routes/health.js";

export interface AppDeps {
  config: Config;
  db: Db;
  mailer: Mailer;
  isBreached: BreachChecker;
  verifyTurnstile: TurnstileVerifier;
  logger?: boolean;
}

/** Builds the Fastify app. Shared by the server and the tests. */
export async function buildApp(deps: AppDeps): Promise<{ app: FastifyInstance; auth: Auth }> {
  const { config, db, logger = true } = deps;
  const options: FastifyServerOptions = {
    logger: logger
      ? {
          // Paths only: query strings may carry tokens or personal data (ADR-0006).
          serializers: {
            req: (req: { method: string; url: string }) => ({
              method: req.method,
              url: req.url.split("?")[0],
            }),
          },
        }
      : false,
    // Requests only arrive through Nginx on the Docker network; it passes the client IP
    // taken from CF-Connecting-IP (ADR-0005 §7).
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  };
  const app = Fastify(options);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const auth = createAuth({ db, config, mailer: deps.mailer, isBreached: deps.isBreached });

  await app.register(healthRoutes, { db });
  await app.register(activateRoutes, {
    db,
    auth,
    verifyTurnstile: deps.verifyTurnstile,
    isBreached: deps.isBreached,
  });
  await app.register(authRoutes, { auth, origin: config.ADMIN_ORIGIN });
  await app.register(confirmEmailRoutes, { db, mailer: deps.mailer });
  const admin = { db, auth, mailer: deps.mailer, adminOrigin: config.ADMIN_ORIGIN };
  await app.register(meRoutes, admin);
  await app.register(usersRoutes, admin);
  await app.register(auditRoutes, { db, auth });

  return { app, auth };
}
