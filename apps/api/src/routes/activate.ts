import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { z } from "zod";
import type { Auth } from "../auth/auth.js";
import { validateNewPassword, type BreachChecker } from "../auth/password.js";
import type { TurnstileVerifier } from "../auth/turnstile.js";
import { writeAudit } from "../audit/audit.js";
import type { Db } from "../lib/db.js";
import { newId } from "../lib/id.js";
import { Limiter } from "../lib/limiter.js";
import { hashToken } from "../lib/tokens.js";
import { sendFetchResponse } from "./auth.js";

const tokenSchema = z.string().min(20).max(100);

const activateBody = z.object({
  token: tokenSchema,
  password: z.string().max(1000),
  turnstileToken: z.string().max(2048).optional(),
});

interface Deps {
  db: Db;
  auth: Auth;
  verifyTurnstile: TurnstileVerifier;
  isBreached: BreachChecker;
}

const invalid = { error: { code: "INVITATION_INVALID", message: "invitation is invalid or expired" } };

/**
 * Account activation (PRD-0004 §5, SPEC-0003 §6.1). After the password is set the user goes
 * straight to the sign-in code step: the server performs the password step itself, but no
 * session exists until the emailed code is entered.
 */
export const activateRoutes: FastifyPluginAsync<Deps> = async (
  app,
  { db, auth, verifyTurnstile, isBreached },
) => {
  const limiter = new Limiter();

  const findInvitation = async (token: string) => {
    const invitation = await db.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    const usable =
      invitation &&
      !invitation.usedAt &&
      !invitation.revokedAt &&
      invitation.expiresAt > new Date() &&
      invitation.user.status === "pending" &&
      !invitation.user.banned;
    return usable ? invitation : null;
  };

  const tooMany = (reply: FastifyReply, wait: number) =>
    reply
      .code(429)
      .header("retry-after", wait)
      .send({ error: { code: "RATE_LIMITED", message: "Too many requests" } });

  // Rate limits (SPEC-0003 §5.3):
  // - checking a link is cheap and tokens cannot be guessed (32 random bytes): generous limit;
  // - submitting: a generous flood cap, plus a tighter limit that counts only suspicious failures
  //   (invalid link, failed human check, malformed request). A password rejected by the rules
  //   or the breach check is a person choosing a password and is not counted.
  app.addHook("onRequest", async (request, reply) => {
    const ip = request.ip;
    const wait =
      request.method === "POST"
        ? limiter.check(`activate:fail:${ip}`, 10) || limiter.hit(`activate:submit:${ip}`, 100, 900)
        : limiter.hit(`activate:check:${ip}`, 60, 900);
    if (wait) return tooMany(reply, wait);
  });
  const countFailure = (ip: string) => limiter.hit(`activate:fail:${ip}`, 10, 900);

  app.get("/api/auth/activate/:token", async (request, reply) => {
    const token = tokenSchema.safeParse((request.params as { token: string }).token);
    const invitation = token.success ? await findInvitation(token.data) : null;
    if (!invitation) return reply.code(404).send(invalid);
    return { email: invitation.user.email, name: invitation.user.name, locale: invitation.user.locale };
  });

  app.post("/api/auth/activate", async (request, reply) => {
    const body = activateBody.safeParse(request.body);
    if (!body.success) {
      countFailure(request.ip);
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "invalid request" } });
    }
    if (!(await verifyTurnstile(body.data.turnstileToken, request.ip))) {
      countFailure(request.ip);
      return reply
        .code(400)
        .send({ error: { code: "CAPTCHA_FAILED", message: "captcha verification failed" } });
    }

    const invitation = await findInvitation(body.data.token);
    if (!invitation) {
      countFailure(request.ip);
      return reply.code(404).send(invalid);
    }
    const { user } = invitation;

    const problem = await validateNewPassword(body.data.password, user.email, isBreached);
    if (problem) return reply.code(400).send({ error: { code: `PASSWORD_${problem}`, message: problem } });

    const ctx = await auth.$context;
    const passwordHash = await ctx.password.hash(body.data.password);

    await db.$transaction(async (tx) => {
      // Guard against two concurrent activations with the same link.
      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, usedAt: null, revokedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new Error("invitation already used");
      await tx.account.create({
        data: {
          id: newId(),
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { status: "active", emailVerified: true, twoFactorEnabled: true },
      });
      await writeAudit(tx, {
        action: "user.activated",
        actorId: user.id,
        actorLabel: user.name,
        targetType: "user",
        targetId: user.id,
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });
    });

    // Password step on the user's behalf: Better Auth answers with the two-factor challenge
    // and its cookie; the browser continues with send-otp / verify-otp.
    const response = await auth.api.signInEmail({
      body: { email: user.email, password: body.data.password },
      headers: new Headers({ "x-real-ip": request.ip, "user-agent": request.headers["user-agent"] ?? "" }),
      asResponse: true,
    });
    return sendFetchResponse(reply, response);
  });
};
