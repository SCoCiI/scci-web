/**
 * Supported locales (ADR-0003; locale list defined in docs/prd/README.md).
 * Codes are BCP 47. URL prefixes are lowercase.
 */

export type Direction = "ltr" | "rtl";

export interface LocaleInfo {
  /** BCP 47 code, used for `<html lang>` and message files. */
  code: string;
  /** Lowercase URL prefix segment, e.g. `zh-hans`. */
  prefix: string;
  /** Language name written in the language itself. */
  nativeName: string;
  dir: Direction;
}

export const PUBLIC_LOCALES = [
  { code: "en", prefix: "en", nativeName: "English", dir: "ltr" },
  { code: "ga", prefix: "ga", nativeName: "Gaeilge", dir: "ltr" },
  { code: "zh-Hans", prefix: "zh-hans", nativeName: "简体中文", dir: "ltr" },
  { code: "zh-Hant", prefix: "zh-hant", nativeName: "繁體中文", dir: "ltr" },
  { code: "ja", prefix: "ja", nativeName: "日本語", dir: "ltr" },
  { code: "ko", prefix: "ko", nativeName: "한국어", dir: "ltr" },
  { code: "mn", prefix: "mn", nativeName: "Монгол", dir: "ltr" },
  { code: "vi", prefix: "vi", nativeName: "Tiếng Việt", dir: "ltr" },
  { code: "th", prefix: "th", nativeName: "ไทย", dir: "ltr" },
  { code: "id", prefix: "id", nativeName: "Bahasa Indonesia", dir: "ltr" },
  { code: "ms", prefix: "ms", nativeName: "Bahasa Melayu", dir: "ltr" },
  { code: "fil", prefix: "fil", nativeName: "Filipino", dir: "ltr" },
  { code: "hi", prefix: "hi", nativeName: "हिन्दी", dir: "ltr" },
  { code: "ur", prefix: "ur", nativeName: "اردو", dir: "rtl" },
  { code: "bn", prefix: "bn", nativeName: "বাংলা", dir: "ltr" },
  { code: "ml", prefix: "ml", nativeName: "മലയാളം", dir: "ltr" },
  { code: "ta", prefix: "ta", nativeName: "தமிழ்", dir: "ltr" },
  { code: "pa", prefix: "pa", nativeName: "ਪੰਜਾਬੀ", dir: "ltr" },
  { code: "ne", prefix: "ne", nativeName: "नेपाली", dir: "ltr" },
  { code: "si", prefix: "si", nativeName: "සිංහල", dir: "ltr" },
] as const satisfies readonly LocaleInfo[];

export type PublicLocale = (typeof PUBLIC_LOCALES)[number]["code"];

export const PUBLIC_LOCALE_CODES = PUBLIC_LOCALES.map((l) => l.code) as PublicLocale[];

export const DEFAULT_LOCALE: PublicLocale = "en";

/** Back-office UI languages (ADR-0003 §11). */
export const ADMIN_LOCALES = ["zh-Hans", "zh-Hant", "en"] as const satisfies readonly PublicLocale[];

export function getLocaleInfo(code: string): LocaleInfo | undefined {
  return PUBLIC_LOCALES.find((l) => l.code === code);
}
