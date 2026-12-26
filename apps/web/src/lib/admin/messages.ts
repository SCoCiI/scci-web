import type { AdminLocale } from "@scci/shared";
import { createTranslator } from "next-intl";
import { mergeMessages, type Messages } from "@/i18n/merge-messages";

/** Back-office messages; missing keys fall back to English (ADR-0003 §6). */
export async function loadAdminMessages(locale: AdminLocale): Promise<Messages> {
  const english = (await import("../../../messages/admin/en.json")).default as Messages;
  if (locale === "en") return english;
  const own = (await import(`../../../messages/admin/${locale}.json`)).default as Messages;
  return mergeMessages(english, own);
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Server-side translator for back-office pages (they sit outside the [locale] routing). */
export async function adminTranslator(locale: AdminLocale, namespace?: string): Promise<Translate> {
  const messages = await loadAdminMessages(locale);
  return createTranslator({ locale, messages, namespace } as never) as unknown as Translate;
}
