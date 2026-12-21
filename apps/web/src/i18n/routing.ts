import { defineRouting } from "next-intl/routing";
import { DEFAULT_LOCALE, PUBLIC_LOCALES, PUBLIC_LOCALE_CODES } from "@scci/shared";

// URL path prefix is the only locale source; no locale cookie (ADR-0002 §6, ADR-0003 §2).
export const routing = defineRouting({
  locales: PUBLIC_LOCALE_CODES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: {
    mode: "always",
    prefixes: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}`])),
  },
  localeCookie: false,
  localeDetection: true,
});
