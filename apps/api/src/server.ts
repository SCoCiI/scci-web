import { buildApp } from "./app.js";
import { createBreachChecker } from "./auth/password.js";
import { createTurnstileVerifier } from "./auth/turnstile.js";
import { loadConfig } from "./config.js";
import { createDb } from "./lib/db.js";
import { SQSClient } from "@aws-sdk/client-sqs";
import { createBulkMailer, createMailer } from "./mail/mailer.js";
import { deleteExpiredRequests } from "./subscribers/cleanup.js";
import { startFeedbackPoller } from "./subscribers/feedback.js";
import { startWorker } from "./jobs/worker.js";
import { sendPush } from "./pushes/send.js";
import { deriveKeys } from "./subscribers/crypto.js";
import { fetchCsoTable } from "./cso/client.js";
import { startCsoRefresh } from "./cso/refresh.js";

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

// Background jobs: bulk push sending (SPEC-0006 §4).
const worker = config.SUBSCRIBER_SECRET
  ? startWorker({
      db,
      log: app.log,
      handlers: {
        "push.send": (job) =>
          sendPush(
            {
              db,
              mailer: createBulkMailer({
                from: config.PUSH_FROM,
                smtpUrl: config.SMTP_URL,
                sesRegion: config.SES_REGION,
              }),
              keys: deriveKeys(config.SUBSCRIBER_SECRET!),
              publicOrigin: config.PUBLIC_ORIGIN.replace(/\/+$/, ""),
              rate: config.PUSH_SEND_RATE,
            },
            (job.payload as { pushId: string }).pushId,
            job.id,
          ),
      },
    })
  : null;

// SES bounces and complaints (SPEC-0006 §8).
const feedback =
  config.SUBSCRIBER_SECRET && config.SES_FEEDBACK_QUEUE_URL
    ? startFeedbackPoller({
        sqs: new SQSClient({ region: config.SES_REGION }),
        queueUrl: config.SES_FEEDBACK_QUEUE_URL,
        db,
        keys: deriveKeys(config.SUBSCRIBER_SECRET),
        log: app.log,
      })
    : null;

// Public data tab: CSO statistics, refreshed monthly (SPEC-0009 §5.2).
const csoOn = (config.CSO_REFRESH ?? (config.NODE_ENV === "production" ? "on" : "off")) === "on";
const cso = csoOn ? startCsoRefresh({ db, fetchTable: fetchCsoTable, mailer, log: app.log }) : null;

const shutdown = async () => {
  cso?.stop();
  await feedback?.stop();
  await worker?.stop();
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
