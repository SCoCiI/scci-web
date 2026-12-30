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
    /** Signs preview links and cookies; shared with the web container (SPEC-0005 §4). */
    PREVIEW_SECRET: z.string().min(32).optional(),
    /** The public site, for preview links, e.g. https://staging.scci.ie */
    PUBLIC_ORIGIN: z.url().default("http://localhost:3000"),
    /** Master key for subscriber emails: 64 hex characters (ADR-0004 §10, SPEC-0006 §2). */
    SUBSCRIBER_SECRET: z
      .string()
      .regex(/^[0-9a-f]{64}$/i)
      .optional(),
    /** Master key for incident narratives: 64 hex characters (SPEC-0007 §3). Never lose it. */
    INCIDENT_SECRET: z
      .string()
      .regex(/^[0-9a-f]{64}$/i)
      .optional(),
    /** Sender of push emails (PRD-0007 §5). */
    PUSH_FROM: z.string().default("SCCI <news@scci.ie>"),
    /** Push emails per second, within the SES sending rate (ADR-0005 §10). */
    PUSH_SEND_RATE: z.coerce.number().positive().max(50).default(10),
    /** SQS queue receiving SES bounce and complaint notices (SPEC-0006 §8); unset locally and in tests. */
    SES_FEEDBACK_QUEUE_URL: z.url().optional(),
    /** Uploaded images (SPEC-0004 §10.2): a local directory in development, R2 in production. */
    MEDIA_DRIVER: z.enum(["local", "r2"]).default("local"),
    MEDIA_DIR: z.string().default(".media"),
    /** Public address of the stored images, without a trailing slash. */
    MEDIA_PUBLIC_BASE_URL: z.url().optional(),
    R2_ACCOUNT_ID: z.string().optional(),
    R2_BUCKET: z.string().default("scci-media"),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    /** Monthly CSO refresh for the public data tab (SPEC-0009 §5.2); defaults to on in production only. */
    CSO_REFRESH: z.enum(["on", "off"]).optional(),
  })
  .superRefine((c, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (c.MEDIA_DRIVER === "r2") {
      for (const key of [
        "R2_ACCOUNT_ID",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
        "MEDIA_PUBLIC_BASE_URL",
      ] as const) {
        if (!c[key]) issue(key, "required when MEDIA_DRIVER is r2");
      }
    }
    if (c.NODE_ENV !== "production") return;
    if (c.MEDIA_DRIVER !== "r2") issue("MEDIA_DRIVER", "production stores images in R2");
    if (!c.PREVIEW_SECRET) issue("PREVIEW_SECRET", "required in production");
    if (!c.SUBSCRIBER_SECRET) issue("SUBSCRIBER_SECRET", "required in production");
    if (!c.INCIDENT_SECRET) issue("INCIDENT_SECRET", "required in production");
    if (!c.SES_FEEDBACK_QUEUE_URL) issue("SES_FEEDBACK_QUEUE_URL", "required in production");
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
