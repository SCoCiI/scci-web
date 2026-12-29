import { DeleteMessageCommand, ReceiveMessageCommand, type SQSClient } from "@aws-sdk/client-sqs";
import type { Db } from "../lib/db.js";
import { emailLookup, type SubscriberKeys } from "./crypto.js";

/**
 * SES bounce and complaint notices, delivered SES → SNS → SQS (SPEC-0006 §8, PRD-0007 §4.6).
 * Hard bounces and complaints remove the subscriber at once; soft bounces do after 3.
 */

export const SOFT_BOUNCE_LIMIT = 3;

export type Feedback =
  | { kind: "hard-bounce" | "complaint" | "soft-bounce"; messageId: string | null; recipients: string[] }
  | { kind: "ignored"; reason: string };

interface Recipient {
  emailAddress?: unknown;
}

const addresses = (list: unknown): string[] =>
  Array.isArray(list)
    ? list
        .map((r: Recipient) => r?.emailAddress)
        .filter((a): a is string => typeof a === "string" && a.includes("@"))
    : [];

/**
 * Reads one SQS message body: an SNS envelope whose Message is the SES notice, or the notice
 * itself when raw message delivery is on. Throws on anything that is not JSON.
 */
export function parseFeedback(body: string): Feedback {
  let notice = JSON.parse(body) as Record<string, unknown>;
  if (typeof notice.Message === "string" && typeof notice.Type === "string") {
    if (notice.Type !== "Notification") return { kind: "ignored", reason: `sns ${notice.Type}` };
    notice = JSON.parse(notice.Message) as Record<string, unknown>;
  }
  // Identity notifications use notificationType; configuration-set events use eventType.
  const type = notice.notificationType ?? notice.eventType;
  const mail = notice.mail as { messageId?: unknown } | undefined;
  const messageId = typeof mail?.messageId === "string" ? mail.messageId : null;
  if (type === "Bounce") {
    const bounce = notice.bounce as { bounceType?: unknown; bouncedRecipients?: unknown } | undefined;
    return {
      // Undetermined: SES could not tell, so it is not treated as permanent.
      kind: bounce?.bounceType === "Permanent" ? "hard-bounce" : "soft-bounce",
      messageId,
      recipients: addresses(bounce?.bouncedRecipients),
    };
  }
  if (type === "Complaint") {
    const complaint = notice.complaint as { complainedRecipients?: unknown } | undefined;
    return { kind: "complaint", messageId, recipients: addresses(complaint?.complainedRecipients) };
  }
  return { kind: "ignored", reason: `type ${String(type)}` };
}

/** Applies one notice. Idempotent, so a message received twice does no harm. */
export async function applyFeedback(db: Db, keys: SubscriberKeys, feedback: Feedback): Promise<void> {
  if (feedback.kind === "ignored") return;
  const lookups = feedback.recipients.map((r) => emailLookup(keys, r));
  if (feedback.kind === "soft-bounce") {
    await db.$transaction(async (tx) => {
      await tx.subscriber.updateMany({
        where: { emailLookup: { in: lookups } },
        data: { softBounces: { increment: 1 } },
      });
      await tx.subscriber.deleteMany({
        where: { emailLookup: { in: lookups }, softBounces: { gte: SOFT_BOUNCE_LIMIT } },
      });
    });
    return;
  }
  await db.$transaction(async (tx) => {
    // Push emails have a delivery record; confirmation emails do not, but the request is removed too.
    if (feedback.messageId) {
      await tx.pushDelivery.updateMany({
        where: { sesMessageId: feedback.messageId, status: "sent" },
        data: { status: feedback.kind === "complaint" ? "complained" : "bounced" },
      });
    }
    await tx.subscriber.deleteMany({ where: { emailLookup: { in: lookups } } });
  });
}

interface Log {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

/** Receives until the queue is empty. Messages that fail to apply stay and come back later. */
export async function drainFeedbackQueue(deps: {
  sqs: Pick<SQSClient, "send">;
  queueUrl: string;
  db: Db;
  keys: SubscriberKeys;
  log: Log;
  signal?: AbortSignal;
  waitSeconds?: number;
}): Promise<number> {
  let handled = 0;
  while (!deps.signal?.aborted) {
    const res = await deps.sqs.send(
      new ReceiveMessageCommand({
        QueueUrl: deps.queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: deps.waitSeconds ?? 20,
      }),
      { abortSignal: deps.signal },
    );
    const messages = res.Messages ?? [];
    for (const m of messages) {
      let feedback: Feedback;
      try {
        feedback = parseFeedback(m.Body ?? "");
      } catch {
        // Never readable, so never useful: drop it instead of receiving it forever.
        deps.log.warn({ messageId: m.MessageId }, "unreadable SES feedback message dropped");
        await deps.sqs.send(
          new DeleteMessageCommand({ QueueUrl: deps.queueUrl, ReceiptHandle: m.ReceiptHandle }),
        );
        continue;
      }
      try {
        await applyFeedback(deps.db, deps.keys, feedback);
      } catch (error) {
        deps.log.warn({ err: (error as Error).message }, "SES feedback not applied; will retry");
        continue;
      }
      await deps.sqs.send(
        new DeleteMessageCommand({ QueueUrl: deps.queueUrl, ReceiptHandle: m.ReceiptHandle }),
      );
      // No email addresses in the log (PRD-0007 §6).
      if (feedback.kind !== "ignored") deps.log.info({ kind: feedback.kind }, "SES feedback applied");
      handled++;
    }
    if (messages.length < 10) break;
  }
  return handled;
}

/** Every minute (SPEC-0006 §4); runs one drain at a time. */
export function startFeedbackPoller(deps: Omit<Parameters<typeof drainFeedbackQueue>[0], "signal">) {
  const controller = new AbortController();
  let running: Promise<unknown> | null = null;
  const tick = () => {
    if (running || controller.signal.aborted) return;
    running = drainFeedbackQueue({ ...deps, signal: controller.signal })
      .catch((error: Error) => {
        if (!controller.signal.aborted) deps.log.warn({ err: error.message }, "SES feedback poll failed");
      })
      .finally(() => (running = null));
  };
  const timer = setInterval(tick, 60_000);
  timer.unref();
  tick();
  return {
    async stop() {
      clearInterval(timer);
      controller.abort();
      await running;
    },
  };
}
