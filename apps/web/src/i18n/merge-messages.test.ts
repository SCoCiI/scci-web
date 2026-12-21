import { describe, expect, it } from "vitest";
import { mergeMessages } from "./merge-messages";

describe("mergeMessages", () => {
  const en = { nav: { home: "Home", contact: "Contact" }, footer: { terms: "Terms of use" } };

  it("uses the translated value when present", () => {
    expect(mergeMessages(en, { nav: { home: "首页" } }).nav).toEqual({ home: "首页", contact: "Contact" });
  });

  it("falls back to English per key, not per file", () => {
    const merged = mergeMessages(en, { nav: { home: "首页" } });
    expect(merged.footer).toEqual({ terms: "Terms of use" });
  });

  it("does not mutate the base messages", () => {
    mergeMessages(en, { nav: { home: "首页" } });
    expect(en.nav.home).toBe("Home");
  });
});
