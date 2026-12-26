import { ADMIN_LOCALES, isAdminLocale, type AdminLocale } from "@scci/shared";

/** Request header set by the proxy with the pre-sign-in back-office language. */
export const ADMIN_LOCALE_HEADER = "x-admin-locale";

/**
 * Back-office language before sign-in (ADR-0003 §11, SPEC-0003 §9.3): `?lang=` wins, then the
 * browser's Accept-Language; no cookie. After sign-in the account's language is used.
 */
export function pickAdminLocale(lang: string | null, acceptLanguage: string | null): AdminLocale {
  if (isAdminLocale(lang)) return lang;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const tag = part.split(";")[0]!.trim().toLowerCase();
    if (!tag) continue;
    if (tag === "zh-tw" || tag === "zh-hk" || tag === "zh-mo" || tag.startsWith("zh-hant")) return "zh-Hant";
    if (tag.startsWith("zh")) return "zh-Hans";
    if (tag.startsWith("en")) return "en";
  }
  return "zh-Hans";
}

export const ADMIN_LOCALE_LABELS: Record<AdminLocale, string> = {
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  en: "English",
};

export { ADMIN_LOCALES };
