import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import type { Db } from "./lib/db.js";
import { healthRoutes } from "./routes/health.js";

export interface AppOptions {
  db: Db;
  logger?: boolean;
}

/** Builds the Fastify app. Shared by the server and the tests. */
export async function buildApp({ db, logger = true }: AppOptions): Promise<FastifyInstance> {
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

  await app.register(healthRoutes, { db });
  return app;
}
