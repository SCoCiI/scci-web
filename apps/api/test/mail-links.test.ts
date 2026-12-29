import { describe, expect, it } from "vitest";
import { renderPushEmail } from "../src/mail/push-email.js";
import { render, setMailSiteOrigin, templates } from "../src/mail/templates.js";

// "Contact an administrator" / "contact us" link to the contact page (P3).

describe("contact links in emails", () => {
  it("system emails link 'contact an administrator' in the reader's language", () => {
    setMailSiteOrigin("https://site.test/");
    const zh = render("zh-Hant", templates.passwordChanged("zh-Hant"));
    expect(zh.html).toContain(
      '<a href="https://site.test/zh-hant/contact" style="color:#18605a">聯絡管理員</a>',
    );
    expect(zh.text).toContain("聯絡管理員（https://site.test/zh-hant/contact）");
    const en = render("en", templates.passwordChanged("en"));
    expect(en.html).toMatch(/<a href="https:\/\/site.test\/en\/contact"[^>]*>contact an administrator<\/a>/);
  });

  it("push emails link 'contact us'", () => {
    const mail = renderPushEmail({
      locale: "zh-Hans",
      subject: "s",
      body: "b",
      unsubscribeUrl: "https://site.test/zh-hans/unsubscribe",
      oneClickUrl: "https://site.test/one-click",
      contactUrl: "https://site.test/zh-hans/contact",
    });
    expect(mail.html).toMatch(/「<a href="https:\/\/site.test\/zh-hans\/contact"[^>]*>联系我们<\/a>」/);
    expect(mail.text).toContain("https://site.test/zh-hans/contact");
  });
});
