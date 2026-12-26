import { z } from "zod";

/** Cloudflare's test secret: every Turnstile token passes (local development only). */
export const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";

/** Runtime configuration, validated once at start-up (SPEC-0003 §10, §11). */
const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    /** Application account (no UPDATE/DELETE on audit_log). mysql://user:pass@host:3306/scci */
    DATABASE_URL: z.string().startsWith("mysql://"),
    /** Signs sessions and tokens. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** Origin of the back office, e.g. https://admin.scci.ie. Used for links in emails and CSRF checks. */
    ADMIN_ORIGIN: z.url(),
    /** Turnstile server-side secret; "disabled" turns the check off (tests only). */
    TURNSTILE_SECRET_KEY: z.string().min(1),
    MAIL_FROM: z.string().default("SCCI <no-reply@scci.ie>"),
    /** Local development: send mail over SMTP (Mailpit). Otherwise Amazon SES is used. */
    SMTP_URL: z.string().optional(),
    SES_REGION: z.string().default("eu-west-1"),
    /** Have I Been Pwned range API; "off" skips the check (tests only). */
    PASSWORD_BREACH_CHECK: z.enum(["on", "off"]).default("on"),
    /** Next.js inside the Docker network, for revalidating public pages (SPEC-0004 §9.2). */
    WEB_INTERNAL_URL: z.url().optional(),
    /** Shared with the web container; without it, pages only refresh on their hourly expiry. */
    REVALIDATE_SECRET: z.string().min(32).optional(),
  })
  .superRefine((c, ctx) => {
    if (c.NODE_ENV !== "production") return;
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!c.ADMIN_ORIGIN.startsWith("https://")) issue("ADMIN_ORIGIN", "must be https in production");
    if (c.TURNSTILE_SECRET_KEY === "disabled" || c.TURNSTILE_SECRET_KEY === TURNSTILE_TEST_SECRET)
      issue("TURNSTILE_SECRET_KEY", "a real secret is required in production");
    if (c.PASSWORD_BREACH_CHECK === "off") issue("PASSWORD_BREACH_CHECK", "must be on in production");
    if (c.SMTP_URL) issue("SMTP_URL", "production sends mail through SES");
  });

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}
