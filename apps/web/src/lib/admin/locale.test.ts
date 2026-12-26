import { describe, expect, it } from "vitest";
import { pickAdminLocale } from "./locale";

describe("pickAdminLocale", () => {
  it("prefers ?lang=", () => expect(pickAdminLocale("en", "zh-CN")).toBe("en"));
  it("maps Taiwan and Hong Kong Chinese to Traditional", () => {
    expect(pickAdminLocale(null, "zh-TW,zh;q=0.9")).toBe("zh-Hant");
    expect(pickAdminLocale(null, "zh-HK")).toBe("zh-Hant");
  });
  it("maps other Chinese to Simplified", () =>
    expect(pickAdminLocale(null, "zh-CN,en;q=0.8")).toBe("zh-Hans"));
  it("uses the first supported language", () => expect(pickAdminLocale(null, "ga,en-IE;q=0.9")).toBe("en"));
  it("falls back to Simplified Chinese", () => expect(pickAdminLocale("xx", "fr-FR")).toBe("zh-Hans"));
});
