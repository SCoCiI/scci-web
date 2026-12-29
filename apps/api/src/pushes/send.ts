import { getLocaleInfo, type SubscriptionLocale } from "@scci/shared";
import type { Db } from "../lib/db.js";
import { touchJob } from "../jobs/queue.js";
import type { Mailer } from "../mail/mailer.js";
import { renderPushEmail } from "../mail/push-email.js";
import { decryptEmail, unsubscribeToken, type SubscriberKeys } from "../subscribers/crypto.js";

/**
 * Sends one push to its queued deliveries (SPEC-0006 §4). Idempotent: only deliveries still
 * "queued" are sent, so a restart continues where it stopped and never sends twice.
 */

export interface PushSendDeps {
  db: Db;
  mailer: Mailer;
  keys: SubscriberKeys;
  publicOrigin: string;
  /** Emails per second. */
  rate: number;
  sleep?: (ms: number) => Promise<void>;
}

const RETRY_DELAYS_MS = [1000, 5000, 30_000];

export function pushLinks(
  publicOrigin: string,
  keys: SubscriberKeys,
  subscriberId: string,
  pushId: string | null,
  locale: string,
) {
  const prefix = getLocaleInfo(locale)?.prefix ?? "en";
  const token = encodeURIComponent(unsubscribeToken(keys, subscriberId, pushId));
  return {
    unsubscribeUrl: `${publicOrigin}/${prefix}/unsubscribe?t=${token}`,
    oneClickUrl: `${publicOrigin}/api/public/subscription/unsubscribe/one-click?t=${token}`,
    contactUrl: `${publicOrigin}/${prefix}/contact`,
  };
}

export async function sendPush(deps: PushSendDeps, pushId: string, jobId?: string) {
  const { db, mailer, keys, publicOrigin } = deps;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const push = await db.push.findUnique({ where: { id: pushId }, include: { translations: true } });
  if (!push) return;
  const text = Object.fromEntries(push.translations.map((t) => [t.locale, t]));

  for (;;) {
    const batch = await db.pushDelivery.findMany({
      where: { pushId, status: "queued" },
      take: 50,
      orderBy: { id: "asc" },
    });
    if (batch.length === 0) break;
    if (jobId) await touchJob(db, jobId);
    for (const delivery of batch) {
      const subscriber = delivery.subscriberId
        ? await db.subscriber.findUnique({ where: { id: delivery.subscriberId } })
        : null;
      // Unsubscribed (or bounced) since the push was started: nothing to send.
      if (!subscriber || subscriber.status !== "confirmed") {
        await db.pushDelivery.update({ where: { id: delivery.id }, data: { status: "skipped" } });
        continue;
      }
      // A value that cannot be decrypted will not improve with retries.
      let to: string;
      try {
        to = decryptEmail(keys, subscriber.emailEncrypted);
      } catch {
        await db.pushDelivery.update({
          where: { id: delivery.id },
          data: { status: "failed", lastError: "cannot decrypt the subscriber's email" },
        });
        continue;
      }
      const locale = delivery.locale as SubscriptionLocale;
      const t = text[locale] ?? text.en!;
      const mail = renderPushEmail({
        locale,
        subject: t.subject,
        body: t.body,
        ...pushLinks(publicOrigin, keys, subscriber.id, pushId, locale),
      });
      let lastError = "";
      let sent = false;
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length && !sent; attempt++) {
        if (attempt > 0) await sleep(RETRY_DELAYS_MS[attempt - 1]!);
        try {
          const result = await mailer({ to, ...mail });
          await db.pushDelivery.update({
            where: { id: delivery.id },
            data: {
              status: "sent",
              sentAt: new Date(),
              attempts: attempt + 1,
              sesMessageId: (result && result.messageId) || null,
            },
          });
          sent = true;
        } catch (error) {
          lastError = (error as Error).message.slice(0, 300);
        }
      }
      if (!sent) {
        await db.pushDelivery.update({
          where: { id: delivery.id },
          data: { status: "failed", attempts: RETRY_DELAYS_MS.length + 1, lastError },
        });
      }
      await sleep(1000 / deps.rate);
    }
  }
  await db.push.update({ where: { id: pushId }, data: { status: "sent" } });
}
