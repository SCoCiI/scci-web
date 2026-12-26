import { isAdminLocale, type AdminLocale } from "@scci/shared";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { captcha, twoFactor } from "better-auth/plugins";
import { ANONYMOUS, writeAudit } from "../audit/audit.js";
import type { Config } from "../config.js";
import type { Db } from "../lib/db.js";
import { newId } from "../lib/id.js";
import { Limiter } from "../lib/limiter.js";
import type { Mailer } from "../mail/mailer.js";
import { render, templates } from "../mail/templates.js";
import { validateNewPassword, type BreachChecker } from "./password.js";

/**
 * Better Auth configuration (ADR-0007, SPEC-0003 §5).
 *
 * Only the endpoints listed in ALLOWED_AUTH_PATHS (routes/auth.ts) are reachable over HTTP.
 * Accounts are created by invitation only; sign-up is disabled.
 */

export const SESSION_MAX_AGE_DAYS = 30;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_PER_LOGIN = 5;
/** Failed sign-ins per email in 15 minutes before a temporary block (PRD-0004 §6). */
const LOGIN_FAILURES_PER_EMAIL = 5;

export interface AuthDeps {
  db: Db;
  config: Config;
  mailer: Mailer;
  isBreached: BreachChecker;
}

const localeOf = (user: object): AdminLocale => {
  const locale = (user as { locale?: unknown }).locale;
  return isAdminLocale(locale) ? locale : "zh-Hans";
};

/** The Better Auth error for a failed sign-in, reused so disabled accounts look identical. */
const invalidCredentials = () =>
  new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" });

const tooMany = (retryAfter: number) =>
  new APIError("TOO_MANY_REQUESTS", { code: "RATE_LIMITED", message: "Too many requests", retryAfter });

const clientIp = (headers: Headers | undefined) => headers?.get("x-real-ip") ?? null;
const clientUa = (headers: Headers | undefined) => headers?.get("user-agent") ?? null;

/** The pending two-factor challenge, identified by its cookie (used as a rate-limit key). */
const twoFactorChallenge = (headers: Headers | undefined) =>
  /(?:^|;\s*)(?:__Secure-)?scci\.two_factor=([^;]+)/.exec(headers?.get("cookie") ?? "")?.[1];

export function createAuth({ db, config, mailer, isBreached }: AuthDeps) {
  const limiter = new Limiter();
  const secure = config.ADMIN_ORIGIN.startsWith("https://");

  const sendMail = async (to: string, locale: AdminLocale, copy: Parameters<typeof render>[1]) =>
    mailer({ to, ...render(locale, copy) });

  return betterAuth({
    appName: "SCCI",
    baseURL: config.ADMIN_ORIGIN,
    basePath: "/api/auth",
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.ADMIN_ORIGIN],
    database: prismaAdapter(db, { provider: "mysql" }),
    telemetry: { enabled: false },
    advanced: {
      database: { generateId: () => newId() },
      // Nginx passes the Cloudflare client IP as X-Real-IP (ADR-0005 §7).
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
      useSecureCookies: secure,
      cookiePrefix: "scci",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure },
    },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "volunteer" },
        banned: { type: "boolean", input: false, defaultValue: false },
        status: { type: "string", input: false, defaultValue: "pending" },
        locale: { type: "string", input: false, defaultValue: "zh-Hans" },
        lastLoginAt: { type: "date", input: false, required: false },
      },
    },
    session: {
      expiresIn: 7 * 24 * 3600, // signed out after 7 days without activity
      updateAge: 24 * 3600, // sliding renewal at most once a day
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const u = user as typeof user & { status?: string; banned?: boolean };
        // Pending and disabled accounts get nothing; the response is the same either way.
        if (u.status !== "active" || u.banned) return;
        const url = `${config.ADMIN_ORIGIN}/reset-password?token=${encodeURIComponent(token)}`;
        await sendMail(user.email, localeOf(u), templates.resetPassword(localeOf(u), { url }));
        await writeAudit(db, {
          action: "auth.password.reset_requested",
          actorLabel: ANONYMOUS,
          targetType: "user",
          targetId: user.id,
        });
      },
      onPasswordReset: async ({ user }) => {
        await sendMail(user.email, localeOf(user), templates.passwordChanged(localeOf(user)));
        await writeAudit(db, {
          action: "auth.password.reset",
          actorId: user.id,
          actorLabel: user.name,
          targetType: "user",
          targetId: user.id,
        });
      },
    },
    rateLimit: {
      enabled: config.NODE_ENV !== "test",
      storage: "memory",
      window: 60,
      max: 120,
      customRules: {
        // Per IP, successes included. Generous because offices and schools share one address;
        // guessing is stopped by the per-email failure limit and Turnstile.
        "/sign-in/email": { window: 900, max: 30 },
        "/two-factor/verify-otp": { window: 900, max: 20 },
        "/request-password-reset": { window: 3600, max: 5 },
        // Flood cap only: a new password rejected by the rules or the breach check is a person
        // choosing a password; reset tokens cannot be guessed.
        "/reset-password": { window: 900, max: 100 },
      },
    },
    plugins: [
      twoFactor({
        issuer: "SCCI",
        twoFactorCookieMaxAge: 15 * 60,
        otpOptions: {
          period: 10, // minutes
          digits: 6,
          allowedAttempts: 5,
          sendOTP: async ({ user, otp }) => {
            const locale = localeOf(user);
            await sendMail(user.email, locale, templates.loginCode(locale, { code: otp }));
          },
        },
      }),
      ...(config.TURNSTILE_SECRET_KEY === "disabled"
        ? []
        : [
            captcha({
              provider: "cloudflare-turnstile",
              secretKey: config.TURNSTILE_SECRET_KEY,
              endpoints: ["/sign-in/email", "/request-password-reset"],
            }),
          ]),
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const ip = clientIp(ctx.headers);

        if (ctx.path === "/sign-in/email") {
          const email = String(ctx.body?.email ?? "")
            .trim()
            .toLowerCase();
          // Only failed attempts count (PRD-0004 §6): see the after hook.
          const wait = limiter.check(`login:fail:${email}`, LOGIN_FAILURES_PER_EMAIL);
          if (wait) throw tooMany(wait);
          const user = await db.user.findUnique({ where: { email }, select: { banned: true } });
          // Disabled accounts get the same answer as a wrong password (PRD-0004 §6).
          if (user?.banned) throw invalidCredentials();
        }

        if (ctx.path === "/two-factor/send-otp") {
          const challenge = twoFactorChallenge(ctx.headers) ?? `ip:${ip}`;
          const gap = limiter.hit(`otp:gap:${challenge}`, 1, OTP_RESEND_SECONDS);
          if (gap) throw tooMany(gap);
          const total = limiter.hit(`otp:total:${challenge}`, OTP_MAX_PER_LOGIN, 15 * 60);
          if (total) throw tooMany(total);
        }

        if (ctx.path === "/request-password-reset") {
          const email = String(ctx.body?.email ?? "")
            .trim()
            .toLowerCase();
          const wait = limiter.hit(`reset:email:${email}`, 3, 3600);
          if (wait) throw tooMany(wait);
        }

        if (ctx.path === "/reset-password" || ctx.path === "/change-password") {
          const password = String(ctx.body?.newPassword ?? "");
          let email = "";
          if (ctx.path === "/change-password") {
            email = (await getSessionFromCtx(ctx))?.user.email ?? "";
          } else {
            const token = String(ctx.body?.token ?? "");
            const record = await db.verification.findFirst({
              where: { identifier: `reset-password:${token}` },
            });
            if (record) email = (await db.user.findUnique({ where: { id: record.value } }))?.email ?? "";
          }
          const problem = await validateNewPassword(password, email, isBreached);
          if (problem) throw new APIError("BAD_REQUEST", { code: `PASSWORD_${problem}`, message: problem });
        }

        if (ctx.path === "/sign-out") {
          const session = await getSessionFromCtx(ctx);
          if (session)
            await writeAudit(db, {
              action: "auth.logout",
              actorId: session.user.id,
              actorLabel: session.user.name,
              targetType: "user",
              targetId: session.user.id,
              ip,
              userAgent: clientUa(ctx.headers),
            });
        }
      }),

      after: createAuthMiddleware(async (ctx) => {
        const ip = clientIp(ctx.headers);
        const userAgent = clientUa(ctx.headers);
        const failed = isAPIError(ctx.context.returned);

        if (ctx.path === "/sign-in/email" && failed) {
          const email = String(ctx.body?.email ?? "")
            .trim()
            .toLowerCase();
          limiter.hit(`login:fail:${email}`, LOGIN_FAILURES_PER_EMAIL, 900);
          const user = await db.user.findUnique({ where: { email }, select: { id: true } });
          await writeAudit(db, {
            action: "auth.login.failed",
            actorLabel: ANONYMOUS,
            targetType: user ? "user" : undefined,
            targetId: user?.id,
            ip,
            userAgent,
          });
        }

        if (ctx.path === "/two-factor/send-otp" && !failed) {
          const challenge = twoFactorChallenge(ctx.headers);
          const record = challenge
            ? await db.verification.findFirst({
                where: { identifier: decodeURIComponent(challenge).split(".")[0] },
              })
            : null;
          await writeAudit(db, {
            action: "auth.otp.sent",
            actorLabel: ANONYMOUS,
            targetType: record ? "user" : undefined,
            targetId: record?.value,
            ip,
            userAgent,
          });
        }

        if (ctx.path === "/two-factor/verify-otp") {
          const created = ctx.context.newSession;
          if (created && !failed) {
            await db.user.update({ where: { id: created.user.id }, data: { lastLoginAt: new Date() } });
            await writeAudit(db, {
              action: "auth.login.succeeded",
              actorId: created.user.id,
              actorLabel: created.user.name,
              targetType: "user",
              targetId: created.user.id,
              ip,
              userAgent,
            });
          } else if (failed) {
            await writeAudit(db, { action: "auth.otp.failed", actorLabel: ANONYMOUS, ip, userAgent });
          }
        }

        if (ctx.path === "/change-password" && !failed) {
          const session = ctx.context.session ?? (await getSessionFromCtx(ctx));
          if (session) {
            await sendMail(
              session.user.email,
              localeOf(session.user),
              templates.passwordChanged(localeOf(session.user)),
            );
            await writeAudit(db, {
              action: "auth.password.changed",
              actorId: session.user.id,
              actorLabel: session.user.name,
              targetType: "user",
              targetId: session.user.id,
              ip,
              userAgent,
            });
          }
        }
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
