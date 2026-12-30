import { describe, expect, it } from "vitest";
import { basemapLang } from "./basemap-lang";

describe("basemap language", () => {
  it("uses the page language when the basemap has it", () => {
    for (const l of ["zh-Hans", "zh-Hant", "ja", "ko", "ga", "hi", "vi", "en"])
      expect(basemapLang(l)).toBe(l);
  });
  it("falls back to English otherwise", () => {
    for (const l of ["bn", "fil", "ml", "mn", "ms", "pa", "si", "ta", "th"])
      expect(basemapLang(l)).toBe("en");
  });
});
