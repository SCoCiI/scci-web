import type { SQSClient } from "@aws-sdk/client-sqs";
import { beforeAll, describe, expect, it } from "vitest";
import { newId } from "../src/lib/id.js";
import { deriveKeys, emailLookup, encryptEmail } from "../src/subscribers/crypto.js";
import {
  applyFeedback,
  drainFeedbackQueue,
  parseFeedback,
  SOFT_BOUNCE_LIMIT,
} from "../src/subscribers/feedback.js";
import { db, invite, uniqueEmail } from "./helpers.js";

// SPEC-0006 §8, PRD-0007 §4.6

const keys = deriveKeys("ab".repeat(32));

const sesNotice = (
  type: "Bounce" | "Complaint",
  email: string,
  messageId: string,
  bounceType = "Permanent",
) =>
  type === "Bounce"
    ? {
        notificationType: "Bounce",
        bounce: { bounceType, bouncedRecipients: [{ emailAddress: email }] },
        mail: { messageId, destination: [email] },
      }
    : {
        notificationType: "Complaint",
        complaint: { complainedRecipients: [{ emailAddress: email }] },
        mail: { messageId, destination: [email] },
      };
/** What SQS receives from SNS without raw message delivery. */
const envelope = (notice: object) =>
  JSON.stringify({ Type: "Notification", Message: JSON.stringify(notice) });

let userId: string;
beforeAll(async () => {
  ({ userId } = await invite([], uniqueEmail("feedback"), "admin"));
});

async function subscriber(status: "confirmed" | "pending" = "confirmed") {
  const email = uniqueEmail("fb");
  const row = await db.subscriber.create({
    data: {
      id: newId(),
      emailEncrypted: encryptEmail(keys, email),
      emailLookup: emailLookup(keys, email),
      locale: "en",
      status,
    },
  });
  return { ...row, email };
}

async function delivered(subscriberId: string) {
  const pushId = newId();
  await db.push.create({
    data: { id: pushId, status: "sent", createdById: userId, updatedById: userId, recipientCount: 1 },
  });
  const messageId = `ses-${newId()}`;
  await db.pushDelivery.create({
    data: { id: newId(), pushId, subscriberId, locale: "en", status: "sent", sesMessageId: messageId },
  });
  return messageId;
}

const deliveryStatus = async (messageId: string) =>
  (await db.pushDelivery.findUnique({ where: { sesMessageId: messageId } }))?.status;
const exists = async (id: string) => (await db.subscriber.count({ where: { id } })) > 0;

describe("parseFeedback", () => {
  it("reads SNS envelopes and raw notices", () => {
    const notice = sesNotice("Bounce", "a@example.test", "m1");
    const expected = { kind: "hard-bounce", messageId: "m1", recipients: ["a@example.test"] };
    expect(parseFeedback(envelope(notice))).toEqual(expected);
    expect(parseFeedback(JSON.stringify(notice))).toEqual(expected);
  });

  it("tells hard bounces, soft bounces and complaints apart", () => {
    expect(parseFeedback(envelope(sesNotice("Bounce", "a@x.test", "m", "Transient"))).kind).toBe(
      "soft-bounce",
    );
    expect(parseFeedback(envelope(sesNotice("Bounce", "a@x.test", "m", "Undetermined"))).kind).toBe(
      "soft-bounce",
    );
    expect(parseFeedback(envelope(sesNotice("Complaint", "a@x.test", "m"))).kind).toBe("complaint");
    // Configuration-set events name the type differently.
    expect(parseFeedback(JSON.stringify({ eventType: "Complaint", complaint: {}, mail: {} })).kind).toBe(
      "complaint",
    );
  });

  it("ignores other notices and throws on unreadable ones", () => {
    expect(parseFeedback(JSON.stringify({ Type: "SubscriptionConfirmation", Message: "x" })).kind).toBe(
      "ignored",
    );
    expect(parseFeedback(envelope({ notificationType: "AmazonSnsSubscriptionSucceeded" })).kind).toBe(
      "ignored",
    );
    expect(parseFeedback(envelope({ notificationType: "Delivery", mail: {} })).kind).toBe("ignored");
    expect(() => parseFeedback("not json")).toThrow();
  });
});

describe("applyFeedback", () => {
  it("hard bounce: marks the delivery and deletes the subscriber", async () => {
    const s = await subscriber();
    const messageId = await delivered(s.id);
    const feedback = parseFeedback(envelope(sesNotice("Bounce", s.email.toUpperCase(), messageId)));
    await applyFeedback(db, keys, feedback);
    expect(await deliveryStatus(messageId)).toBe("bounced");
    expect(await exists(s.id)).toBe(false);
    // Received twice: nothing changes.
    await applyFeedback(db, keys, feedback);
    expect(await deliveryStatus(messageId)).toBe("bounced");
  });

  it("complaint: marks the delivery and deletes the subscriber", async () => {
    const s = await subscriber();
    const messageId = await delivered(s.id);
    await applyFeedback(db, keys, parseFeedback(envelope(sesNotice("Complaint", s.email, messageId))));
    expect(await deliveryStatus(messageId)).toBe("complained");
    expect(await exists(s.id)).toBe(false);
  });

  it("a bounced confirmation email removes the pending request", async () => {
    const s = await subscriber("pending");
    await applyFeedback(db, keys, parseFeedback(envelope(sesNotice("Bounce", s.email, "not-a-push"))));
    expect(await exists(s.id)).toBe(false);
  });

  it(`soft bounces: deleted at the ${SOFT_BOUNCE_LIMIT}rd`, async () => {
    const s = await subscriber();
    const other = await subscriber();
    const soft = () => parseFeedback(envelope(sesNotice("Bounce", s.email, `m-${newId()}`, "Transient")));
    for (let i = 1; i < SOFT_BOUNCE_LIMIT; i++) await applyFeedback(db, keys, soft());
    expect((await db.subscriber.findUnique({ where: { id: s.id } }))?.softBounces).toBe(
      SOFT_BOUNCE_LIMIT - 1,
    );
    await applyFeedback(db, keys, soft());
    expect(await exists(s.id)).toBe(false);
    expect(await exists(other.id)).toBe(true);
  });
});

describe("drainFeedbackQueue", () => {
  it("deletes handled and unreadable messages, keeps those that failed", async () => {
    const s = await subscriber();
    const messages = [
      { MessageId: "1", ReceiptHandle: "r1", Body: envelope(sesNotice("Complaint", s.email, "x")) },
      { MessageId: "2", ReceiptHandle: "r2", Body: "garbage" },
    ];
    const deleted: string[] = [];
    const sqs = {
      send: async (command: { input: { ReceiptHandle?: string } }) => {
        if (command.constructor.name === "ReceiveMessageCommand") return { Messages: messages.splice(0) };
        deleted.push(command.input.ReceiptHandle!);
        return {};
      },
    } as unknown as Pick<SQSClient, "send">;
    const log = { info: () => {}, warn: () => {} };
    const handled = await drainFeedbackQueue({ sqs, queueUrl: "q", db, keys, log, waitSeconds: 0 });
    expect(handled).toBe(1);
    expect(deleted.sort()).toEqual(["r1", "r2"]);
    expect(await exists(s.id)).toBe(false);

    // The database is unavailable: the message stays in the queue for a later attempt.
    messages.push({
      MessageId: "3",
      ReceiptHandle: "r3",
      Body: envelope(sesNotice("Complaint", "y@x.test", "y")),
    });
    const broken = { $transaction: async () => Promise.reject(new Error("down")) } as never;
    await drainFeedbackQueue({ sqs, queueUrl: "q", db: broken, keys, log, waitSeconds: 0 });
    expect(deleted).not.toContain("r3");
  });
});
