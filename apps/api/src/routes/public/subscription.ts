import {
  PRIVACY_POLICY_VERSION,
  SUBSCRIPTION_CONFIRM_DAYS,
  getLocaleInfo,
  subscribeSchema,
  subscriptionTokenSchema,
} from "@scci/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { TurnstileVerifier } from "../../auth/turnstile.js";
import { requireFlag } from "../../flags/flags.js";
import type { Db } from "../../lib/db.js";
import { newId } from "../../lib/id.js";
import { Limiter } from "../../lib/limiter.js";
import type { Mailer } from "../../mail/mailer.js";
import { render, subscriptionTemplates } from "../../mail/templates.js";
import {
  emailLookup,
  encryptEmail,
  hashToken,
  newConfirmToken,
  verifyUnsubscribeToken,
  type SubscriberKeys,
} from "../../subscribers/crypto.js";
import { parse, sendError } from "../admin/http.js";

/** Subscribe, confirm and unsubscribe (PRD-0007 §2–§3, SPEC-0006 §5.1). */

interface Deps {
  db: Db;
  mailer: Mailer;
  keys: SubscriberKeys;
  verifyTurnstile: TurnstileVerifier;
  previewSecret?: string;
  publicOrigin: string;
}

const DAY = 24 * 3600;

export const subscriptionRoutes: FastifyPluginAsync<Deps> = async (
  app,
  { db, mailer, keys, verifyTurnstile, previewSecret, publicOrigin },
) => {
  const limiter = new Limiter();
  const flag = requireFlag(db, previewSecret, "subscription");
  const tooMany = (request: FastifyRequest, key: string, max: number, windowSeconds: number) =>
    limiter.hit(`${key}:${request.ip}`, max, windowSeconds) > 0;

  app.post("/api/public/subscription/subscribe", { preHandler: flag }, async (request, reply) => {
    if (tooMany(request, "subscribe", 10, 3600)) return sendError(reply, 429, "RATE_LIMITED");
    const input = parse(reply, subscribeSchema, request.body);
    if (!input) return;
    if (!(await verifyTurnstile(input.captchaToken, request.ip)))
      return sendError(reply, 400, "CAPTCHA_FAILED");

    const lookup = emailLookup(keys, input.email);
    const existing = await db.subscriber.findUnique({ where: { emailLookup: lookup } });
    // Already subscribed: send nothing, so repeated requests cannot burn the sending quota.
    // The answer is the same either way, so it does not reveal who is subscribed.
    if (existing?.status === "confirmed") return reply.code(202).send({ ok: true });
    // At most 3 confirmation emails per address a day: no mail bombing through our form.
    if (limiter.hit(`confirm-mail:${lookup}`, 3, DAY) > 0) return reply.code(202).send({ ok: true });

    const { token, hash } = newConfirmToken();
    const data = {
      locale: input.locale,
      confirmTokenHash: hash,
      confirmExpiresAt: new Date(Date.now() + SUBSCRIPTION_CONFIRM_DAYS * DAY * 1000),
      policyVersion: PRIVACY_POLICY_VERSION,
    };
    await db.subscriber.upsert({
      where: { emailLookup: lookup },
      create: {
        id: newId(),
        emailEncrypted: encryptEmail(keys, input.email),
        emailLookup: lookup,
        status: "pending",
        ...data,
      },
      update: data,
    });
    const prefix = getLocaleInfo(input.locale)?.prefix ?? "en";
    const url = `${publicOrigin}/${prefix}/subscribe/confirm?token=${encodeURIComponent(token)}`;
    try {
      await mailer({
        to: input.email,
        ...render(input.locale, subscriptionTemplates.confirmSubscription(input.locale, { url })),
      });
    } catch (error) {
      request.log.warn({ err: (error as Error).message }, "confirmation email not sent");
    }
    return reply.code(202).send({ ok: true });
  });

  app.post("/api/public/subscription/confirm", { preHandler: flag }, async (request, reply) => {
    if (tooMany(request, "confirm", 30, 900)) return sendError(reply, 429, "RATE_LIMITED");
    const input = parse(reply, subscriptionTokenSchema, request.body);
    if (!input) return;
    const subscriber = await db.subscriber.findUnique({
      where: { confirmTokenHash: hashToken(input.token) },
    });
    if (!subscriber || !subscriber.confirmExpiresAt || subscriber.confirmExpiresAt < new Date()) {
      return sendError(reply, 400, "INVALID_TOKEN");
    }
    await db.subscriber.update({
      where: { id: subscriber.id },
      data: { status: "confirmed", confirmedAt: new Date(), confirmTokenHash: null, confirmExpiresAt: null },
    });
    return { ok: true, locale: subscriber.locale };
  });

  /** Deletes the subscriber; counts the unsubscribe on the push it came from. Never behind the flag. */
  async function unsubscribe(token: string) {
    const claims = verifyUnsubscribeToken(keys, token);
    if (!claims) return false;
    const { count } = await db.subscriber.deleteMany({ where: { id: claims.subscriberId } });
    if (count > 0 && claims.pushId) {
      await db.$executeRaw`UPDATE push SET unsubscribeCount = unsubscribeCount + 1 WHERE id = ${claims.pushId}`.catch(
        () => undefined, // the push table arrives in step 2
      );
    }
    return true;
  }

  app.post("/api/public/subscription/unsubscribe", async (request, reply) => {
    if (tooMany(request, "unsubscribe", 30, 900)) return sendError(reply, 429, "RATE_LIMITED");
    const input = parse(reply, subscriptionTokenSchema, request.body);
    if (!input) return;
    if (!(await unsubscribe(input.token))) return sendError(reply, 400, "INVALID_TOKEN");
    return { ok: true };
  });

  // RFC 8058 one-click unsubscribe: mail clients POST "List-Unsubscribe=One-Click".
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, body, done) =>
    done(null, body),
  );
  app.post("/api/public/subscription/unsubscribe/one-click", async (request, reply) => {
    if (tooMany(request, "unsubscribe", 30, 900)) return sendError(reply, 429, "RATE_LIMITED");
    const token = (request.query as { t?: string }).t ?? "";
    if (!(await unsubscribe(token))) return sendError(reply, 400, "INVALID_TOKEN");
    return { ok: true };
  });
};
