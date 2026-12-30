import { describe, expect, it } from "vitest";
import { turnstileLanguage } from "./turnstile-language";

describe("turnstileLanguage", () => {
  it("maps our locale codes to ones Turnstile accepts", () => {
    expect(turnstileLanguage("zh-Hans")).toBe("zh-cn");
    expect(turnstileLanguage("zh-Hant")).toBe("zh-tw");
    expect(turnstileLanguage("fil")).toBe("tl");
    expect(turnstileLanguage("en")).toBe("en");
    expect(turnstileLanguage("ja")).toBe("ja");
  });
});
