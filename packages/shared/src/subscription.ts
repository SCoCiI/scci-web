import { z } from "zod";

/**
 * Email subscription (docs/prd/0007-email-subscription.md, docs/spec/0006-email-subscription.md).
 * Push emails exist in Simplified Chinese and English only, so subscribers choose one of these.
 */
export const SUBSCRIPTION_LOCALES = ["zh-Hans", "en"] as const;
export type SubscriptionLocale = (typeof SUBSCRIPTION_LOCALES)[number];

/** Default receiving language for a page language (PRD-0007 §2.1). */
export const defaultSubscriptionLocale = (pageLocale: string): SubscriptionLocale =>
  pageLocale === "zh-Hans" || pageLocale === "zh-Hant" ? "zh-Hans" : "en";

/**
 * Version of the privacy policy a subscriber agreed to. Raise it whenever the policy changes;
 * it is stored with each confirmation (PRD-0007 §2.2).
 */
export const PRIVACY_POLICY_VERSION = "draft-1";

/** Days a confirmation link stays valid; unconfirmed requests are deleted afterwards. */
export const SUBSCRIPTION_CONFIRM_DAYS = 7;

export const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  locale: z.enum(SUBSCRIPTION_LOCALES),
  consent: z.literal(true),
  captchaToken: z.string().max(4096).optional(),
});
export type SubscribeInput = z.infer<typeof subscribeSchema>;

export const subscriptionTokenSchema = z.object({ token: z.string().min(10).max(400) });

// ── Push emails (PRD-0007 §4, SPEC-0006 §5.2) ───────────────────────────────────────

export const PUSH_SUBJECT_MAX = 120;

const pushText = z.object({
  subject: z
    .string()
    .trim()
    .refine((s) => [...s].length <= PUSH_SUBJECT_MAX, { message: `at most ${PUSH_SUBJECT_MAX} characters` })
    .default(""),
  body: z
    .string()
    .refine((s) => [...s].length <= 10_000, { message: "at most 10000 characters" })
    .default(""),
});
export type PushTextInput = z.infer<typeof pushText>;

export const pushFieldsSchema = z.object({
  translations: z.object({ "zh-Hans": pushText, en: pushText }),
});
export const savePushSchema = pushFieldsSchema.extend({ version: z.number().int().positive() });
export const sendPushSchema = z.object({ version: z.number().int().positive() });
export const testPushSchema = z.object({ locale: z.enum(SUBSCRIPTION_LOCALES) });
/** Push list paging: newest first, by ID (UUID v7, so in creation order). */
export const listPushesQuery = z.object({
  cursor: z.string().max(36).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const previewPushSchema = z.object({
  locale: z.enum(SUBSCRIPTION_LOCALES),
  subject: z.string().max(400),
  body: z.string().max(20_000),
});

/** Fields still empty before a push can be sent: both languages need a subject and a body. */
export function missingPushFields(t: Record<SubscriptionLocale, PushTextInput>): string[] {
  return SUBSCRIPTION_LOCALES.flatMap((l) =>
    (["subject", "body"] as const).filter((f) => !t[l][f].trim()).map((f) => `${f}.${l}`),
  );
}
