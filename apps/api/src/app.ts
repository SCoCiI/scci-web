import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { setMailSiteOrigin } from "./mail/templates.js";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import { createAuth, type Auth } from "./auth/auth.js";
import type { BreachChecker } from "./auth/password.js";
import type { TurnstileVerifier } from "./auth/turnstile.js";
import type { Config } from "./config.js";
import type { Db } from "./lib/db.js";
import type { Mailer } from "./mail/mailer.js";
import { activateRoutes } from "./routes/activate.js";
import { createRevalidator, type Revalidate } from "./events/revalidate.js";
import { createLocalStore, createR2Store, type MediaStore } from "./media/store.js";
import { auditRoutes } from "./routes/admin/audit-logs.js";
import { eventsRoutes } from "./routes/admin/events.js";
import { flagsRoutes } from "./routes/admin/flags.js";
import { incidentCategoriesRoutes } from "./routes/admin/incident-categories.js";
import { incidentsRoutes } from "./routes/admin/incidents.js";
import { narrativeKey } from "./incidents/crypto.js";
import { pushesRoutes } from "./routes/admin/pushes.js";
import { createBulkMailer } from "./mail/mailer.js";
import { meRoutes } from "./routes/admin/me.js";
import { usersRoutes } from "./routes/admin/users.js";
import { confirmEmailRoutes } from "./routes/confirm-email.js";
import { authRoutes } from "./routes/auth.js";
import { healthRoutes } from "./routes/health.js";
import { devMediaRoutes } from "./routes/dev-media.js";
import { publicEventsRoutes } from "./routes/public/events.js";
import { publicFlagsRoutes } from "./routes/public/flags.js";
import { publicCsoRoutes } from "./routes/public/cso.js";
import { recordsStatsRoutes } from "./routes/public/records-stats.js";
import { subscriptionRoutes } from "./routes/public/subscription.js";
import { deriveKeys } from "./subscribers/crypto.js";

export interface AppDeps {
  config: Config;
  db: Db;
  mailer: Mailer;
  isBreached: BreachChecker;
  verifyTurnstile: TurnstileVerifier;
  /** Defaults to calling Next.js when WEB_INTERNAL_URL and REVALIDATE_SECRET are set. */
  revalidate?: Revalidate;
  /** Defaults to R2 or the local directory, as configured. */
  media?: MediaStore;
  /** Sends push emails (test emails from the back office); defaults to news@scci.ie via SES or SMTP. */
  pushMailer?: Mailer;
  logger?: boolean;
}

/** Builds the Fastify app. Shared by the server and the tests. */
export async function buildApp(deps: AppDeps): Promise<{ app: FastifyInstance; auth: Auth }> {
  const { config, db, logger = true } = deps;
  // System emails link to the contact page on the public site.
  setMailSiteOrigin(config.PUBLIC_ORIGIN);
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
  const revalidate =
    deps.revalidate ??
    createRevalidator(config.WEB_INTERNAL_URL, config.REVALIDATE_SECRET, (m) => app.log.warn(m));
  const mediaBaseUrl = (
    config.MEDIA_PUBLIC_BASE_URL ?? `http://localhost:${config.API_PORT}/api/dev-media`
  ).replace(/\/+$/, "");
  const media =
    deps.media ??
    (config.MEDIA_DRIVER === "r2"
      ? createR2Store({
          accountId: config.R2_ACCOUNT_ID!,
          bucket: config.R2_BUCKET,
          accessKeyId: config.R2_ACCESS_KEY_ID!,
          secretAccessKey: config.R2_SECRET_ACCESS_KEY!,
        })
      : createLocalStore(config.MEDIA_DIR));
  await app.register(eventsRoutes, { db, auth, revalidate, media, mediaBaseUrl });
  await app.register(publicEventsRoutes, { db, mediaBaseUrl });
  await app.register(flagsRoutes, {
    db,
    auth,
    revalidate,
    previewSecret: config.PREVIEW_SECRET,
    publicOrigin: config.PUBLIC_ORIGIN.replace(/\/+$/, ""),
  });
  await app.register(publicFlagsRoutes, { db });
  await app.register(recordsStatsRoutes, { db, previewSecret: config.PREVIEW_SECRET });
  await app.register(publicCsoRoutes, { db });
  if (config.SUBSCRIBER_SECRET) {
    const keys = deriveKeys(config.SUBSCRIBER_SECRET);
    await app.register(pushesRoutes, {
      db,
      auth,
      keys,
      publicOrigin: config.PUBLIC_ORIGIN.replace(/\/+$/, ""),
      pushMailer:
        deps.pushMailer ??
        createBulkMailer({ from: config.PUSH_FROM, smtpUrl: config.SMTP_URL, sesRegion: config.SES_REGION }),
    });
    await app.register(subscriptionRoutes, {
      db,
      mailer: deps.mailer,
      keys,
      verifyTurnstile: deps.verifyTurnstile,
      previewSecret: config.PREVIEW_SECRET,
      publicOrigin: config.PUBLIC_ORIGIN.replace(/\/+$/, ""),
    });
  }
  await app.register(incidentCategoriesRoutes, { db, auth });
  if (config.INCIDENT_SECRET) {
    await app.register(incidentsRoutes, { db, auth, key: narrativeKey(config.INCIDENT_SECRET) });
  }
  if (config.MEDIA_DRIVER === "local") await app.register(devMediaRoutes, { root: config.MEDIA_DIR });

  return { app, auth };
}
