import { describe, expect, it } from "vitest";
import { ADMIN_LOCALES, DEFAULT_LOCALE, PUBLIC_LOCALES, PUBLIC_LOCALE_CODES, getLocaleInfo } from "./locales";

describe("locale configuration", () => {
  it("has the 20 public locales defined in the PRD", () => {
    expect(PUBLIC_LOCALES).toHaveLength(20);
  });

  it("has unique codes and unique lowercase URL prefixes", () => {
    expect(new Set(PUBLIC_LOCALE_CODES).size).toBe(PUBLIC_LOCALES.length);
    const prefixes = PUBLIC_LOCALES.map((l) => l.prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    for (const p of prefixes) expect(p).toBe(p.toLowerCase());
  });

  it("includes the default and all admin locales", () => {
    expect(PUBLIC_LOCALE_CODES).toContain(DEFAULT_LOCALE);
    for (const l of ADMIN_LOCALES) expect(PUBLIC_LOCALE_CODES).toContain(l);
  });

  it("marks Urdu as right-to-left and others as left-to-right", () => {
    expect(getLocaleInfo("ur")?.dir).toBe("rtl");
    expect(PUBLIC_LOCALES.filter((l) => l.dir === "rtl").map((l) => l.code)).toEqual(["ur"]);
  });
});
