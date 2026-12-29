import type { SubscriptionLocale } from "@scci/shared";
import { markdownToEmail } from "./markdown-email.js";

/**
 * A push email (PRD-0007 §5, SPEC-0006 §6): the same look as the system emails, the written body,
 * and a footer with why it was sent, a no-reply note with the contact page, and unsubscribing.
 */

const ORG: Record<SubscriptionLocale, string> = {
  "zh-Hans": "爱尔兰华人安全委员会",
  en: "Safety Committee of Chinese in Ireland",
};

const FOOTER: Record<
  SubscriptionLocale,
  { why: string; noReply: [before: string, link: string, after: string]; unsubscribe: string }
> = {
  "zh-Hans": {
    why: "你收到这封邮件是因为你在 scci.ie 订阅了爱尔兰华人安全委员会的邮件通知。",
    noReply: [
      "这是一封自动发送的邮件，请不要直接回复。如有任何问题，请通过网站的「",
      "联系我们",
      "」页面与我们联系。",
    ],
    unsubscribe: "退订",
  },
  en: {
    why: "You are receiving this email because you subscribed to updates from the Safety Committee of Chinese in Ireland at scci.ie.",
    noReply: [
      "This email was sent automatically; please do not reply. If you have any questions, please ",
      "contact us",
      " through our website.",
    ],
    unsubscribe: "Unsubscribe",
  },
};

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface PushEmailInput {
  locale: SubscriptionLocale;
  subject: string;
  body: string;
  /** Unsubscribe page for the footer link. */
  unsubscribeUrl: string;
  /** RFC 8058 endpoint for the List-Unsubscribe header. */
  oneClickUrl: string;
  contactUrl: string;
  /** Test emails get "[测试]" / "[Test]" in front of the subject. */
  test?: boolean;
}

export function renderPushEmail(p: PushEmailInput) {
  const f = FOOTER[p.locale];
  const { html: bodyHtml, text: bodyText } = markdownToEmail(p.body);
  const subject = p.test ? `${p.locale === "zh-Hans" ? "[测试]" : "[Test]"} ${p.subject}` : p.subject;
  const FONT =
    "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";

  const html = `<!doctype html>
<html lang="${p.locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f5f4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f5f4">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:${FONT}">
<tr><td style="padding:0 4px 16px">
<span style="font-size:18px;font-weight:700;letter-spacing:1px;color:#18605a">SCCI</span>
<span style="padding-left:8px;font-size:13px;color:#6b7280">${escape(ORG[p.locale])}</span>
</td></tr>
<tr><td style="background:#ffffff;border-radius:16px;border-top:4px solid #249087;padding:32px 28px">
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.4;font-weight:700;color:#0f403b">${escape(p.subject)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.7;color:#6b7280;text-align:center">
${escape(f.why)}<br>
${escape(f.noReply[0])}<a href="${escape(p.contactUrl)}" style="color:#18605a">${escape(f.noReply[1])}</a>${escape(f.noReply[2])}<br>
<a href="${escape(p.unsubscribeUrl)}" style="color:#18605a">${escape(f.unsubscribe)}</a> · ${escape(ORG[p.locale])} · scci.ie
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    p.subject,
    "",
    bodyText,
    "",
    "—",
    f.why,
    `${f.noReply.join("")} ${p.contactUrl}`,
    `${f.unsubscribe}: ${p.unsubscribeUrl}`,
  ].join("\n");

  return {
    subject,
    html,
    text,
    headers: {
      "List-Unsubscribe": `<${p.oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
