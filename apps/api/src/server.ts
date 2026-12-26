import { buildApp } from "./app.js";
import { createBreachChecker } from "./auth/password.js";
import { createTurnstileVerifier } from "./auth/turnstile.js";
import { loadConfig } from "./config.js";
import { createDb } from "./lib/db.js";
import { createMailer } from "./mail/mailer.js";
import { deleteExpiredRequests } from "./subscribers/cleanup.js";

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
const mailer = createMailer({
  from: config.MAIL_FROM,
  smtpUrl: config.SMTP_URL,
  sesRegion: config.SES_REGION,
});
const { app } = await buildApp({
  config,
  db,
  mailer,
  isBreached: createBreachChecker(config.PASSWORD_BREACH_CHECK === "on", (m) => console.warn(m)),
  verifyTurnstile: createTurnstileVerifier(config.TURNSTILE_SECRET_KEY),
});

const shutdown = async () => {
  await app.close();
  await db.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

await app.listen({ host: "0.0.0.0", port: config.API_PORT });

// Hourly: forget subscription requests that were never confirmed (SPEC-0006 §4).
const cleanup = async () => {
  try {
    const removed = await deleteExpiredRequests(db);
    if (removed) app.log.info({ removed }, "expired subscription requests deleted");
  } catch (error) {
    app.log.warn({ err: (error as Error).message }, "subscription cleanup failed");
  }
};
setInterval(cleanup, 3600_000).unref();
void cleanup();
