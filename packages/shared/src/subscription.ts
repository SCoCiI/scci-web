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
