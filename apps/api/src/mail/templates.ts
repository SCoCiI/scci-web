import { getLocaleInfo, type AdminLocale } from "@scci/shared";

/**
 * System email texts (PRD-0004 §13, SPEC-0003 §8): plain text plus a simple HTML version
 * with inline styles. No images, no tracking pixels, links not rewritten.
 */

export interface Copy {
  subject: string;
  /** Heading of the HTML version. */
  title: string;
  lines: string[];
  /** One-time code: in the text version appended to `codeIntro`, in HTML shown in a large box. */
  code?: { intro: string; value: string };
  /** Main link: a button in HTML, the bare URL in text. */
  action?: { url: string; label: string };
  /** Lines after the code or button. */
  after?: string[];
  /** Replaces the default "if this wasn't you, contact an administrator" note. */
  notice?: string;
}

const ORG: Record<AdminLocale, string> = {
  "zh-Hans": "爱尔兰华人安全委员会",
  "zh-Hant": "愛爾蘭華人安全委員會",
  en: "Safety Committee of Chinese in Ireland",
};

/** A sentence with one phrase linked to the contact page. */
type Linked = [before: string, link: string, after: string];

const UI: Record<AdminLocale, { notYou: Linked; auto: string; fallback: string }> = {
  "zh-Hans": {
    notYou: ["如果这不是你本人的操作，请立即", "联系管理员", "。"],
    auto: "此邮件由系统自动发送，请勿直接回复。",
    fallback: "如果按钮无法点击，请把下面的链接复制到浏览器中打开：",
  },
  "zh-Hant": {
    notYou: ["如果這不是你本人的操作，請立即", "聯絡管理員", "。"],
    auto: "此郵件由系統自動發送，請勿直接回覆。",
    fallback: "如果按鈕無法點擊，請把下面的連結複製到瀏覽器中開啟：",
  },
  en: {
    notYou: ["If this wasn't you, ", "contact an administrator", " immediately."],
    auto: "This email was sent automatically. Please don't reply.",
    fallback: "If the button doesn't work, copy this link into your browser:",
  },
};

/** The public site, for links to the contact page (P3); set once at start-up from PUBLIC_ORIGIN. */
let siteOrigin = "https://scci.ie";
export function setMailSiteOrigin(origin: string) {
  siteOrigin = origin.replace(/\/+$/, "");
}
export const contactUrl = (locale: string) =>
  `${siteOrigin}/${getLocaleInfo(locale)?.prefix ?? "en"}/contact`;

export const templates = {
  invitation: (l: AdminLocale, p: { name: string; inviter: string; url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "邀请你加入 SCCI 志愿者团队",
        title: "欢迎加入 SCCI 志愿者团队",
        lines: [
          `${p.name}，你好：`,
          `${p.inviter} 邀请你加入${ORG[l]}（SCCI）志愿者团队。激活账号后，你就可以登录内部系统，参与团队的日常工作。`,
        ],
        action: { url: p.url, label: "激活账号" },
        after: ["激活链接 72 小时内有效，只能使用一次。"],
      },
      "zh-Hant": {
        subject: "邀請你加入 SCCI 志工團隊",
        title: "歡迎加入 SCCI 志工團隊",
        lines: [
          `${p.name}，你好：`,
          `${p.inviter} 邀請你加入${ORG[l]}（SCCI）志工團隊。啟用帳號後，你就可以登入內部系統，參與團隊的日常工作。`,
        ],
        action: { url: p.url, label: "啟用帳號" },
        after: ["啟用連結 72 小時內有效，只能使用一次。"],
      },
      en: {
        subject: "You're invited to join the SCCI volunteer team",
        title: "Welcome to the SCCI volunteer team",
        lines: [
          `Hi ${p.name},`,
          `${p.inviter} has invited you to join the volunteer team of the ${ORG[l]} (SCCI). Once your account is active, you can sign in to our internal system and take part in the team's work.`,
        ],
        action: { url: p.url, label: "Activate account" },
        after: ["The link is valid for 72 hours and can be used once."],
      },
    })[l],

  loginCode: (l: AdminLocale, p: { code: string }): Copy =>
    ({
      "zh-Hans": {
        subject: `登录验证码：${p.code}`,
        title: "登录验证码",
        lines: [],
        code: { intro: "你的登录验证码是：", value: p.code },
        after: ["验证码 10 分钟内有效，请勿告诉任何人。SCCI 的工作人员不会向你索要验证码。"],
      },
      "zh-Hant": {
        subject: `登入驗證碼：${p.code}`,
        title: "登入驗證碼",
        lines: [],
        code: { intro: "你的登入驗證碼是：", value: p.code },
        after: ["驗證碼 10 分鐘內有效，請勿告訴任何人。SCCI 的工作人員不會向你索取驗證碼。"],
      },
      en: {
        subject: `Sign-in code: ${p.code}`,
        title: "Your sign-in code",
        lines: [],
        code: { intro: "Your sign-in code is: ", value: p.code },
        after: ["It is valid for 10 minutes. Never share it with anyone: SCCI will never ask you for it."],
      },
    })[l],

  resetPassword: (l: AdminLocale, p: { url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "重置 SCCI 内部系统密码",
        title: "重置密码",
        lines: ["我们收到了重置你 SCCI 内部系统密码的请求。点击下面的按钮设置新密码："],
        action: { url: p.url, label: "设置新密码" },
        after: ["链接 1 小时内有效，只能使用一次。设置新密码后，所有设备上的登录都会退出。"],
      },
      "zh-Hant": {
        subject: "重設 SCCI 內部系統密碼",
        title: "重設密碼",
        lines: ["我們收到了重設你 SCCI 內部系統密碼的請求。點擊下面的按鈕設定新密碼："],
        action: { url: p.url, label: "設定新密碼" },
        after: ["連結 1 小時內有效，只能使用一次。設定新密碼後，所有裝置上的登入都會登出。"],
      },
      en: {
        subject: "Reset your SCCI internal system password",
        title: "Reset your password",
        lines: [
          "We received a request to reset your SCCI internal system password. Use the button below to set a new one:",
        ],
        action: { url: p.url, label: "Set new password" },
        after: [
          "The link is valid for 1 hour and can be used once. Setting a new password signs you out on all devices.",
        ],
      },
    })[l],

  passwordChanged: (l: AdminLocale): Copy =>
    ({
      "zh-Hans": {
        subject: "你的 SCCI 内部系统密码已修改",
        title: "密码已修改",
        lines: ["你的 SCCI 内部系统密码刚刚被修改，其他设备上的登录已全部退出。"],
      },
      "zh-Hant": {
        subject: "你的 SCCI 內部系統密碼已修改",
        title: "密碼已修改",
        lines: ["你的 SCCI 內部系統密碼剛剛被修改，其他裝置上的登入已全部登出。"],
      },
      en: {
        subject: "Your SCCI internal system password was changed",
        title: "Password changed",
        lines: [
          "Your SCCI internal system password was just changed, and you were signed out on other devices.",
        ],
      },
    })[l],

  confirmNewEmail: (l: AdminLocale, p: { url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "确认你的新邮箱",
        title: "确认新邮箱",
        lines: ["我们收到请求，你的 SCCI 内部系统账号邮箱将改为这个地址。点击下面的按钮确认："],
        action: { url: p.url, label: "确认新邮箱" },
        after: ["链接 24 小时内有效；不确认则不会更改。"],
      },
      "zh-Hant": {
        subject: "確認你的新電子郵件",
        title: "確認新電子郵件",
        lines: ["我們收到請求，你的 SCCI 內部系統帳號電子郵件將改為這個地址。點擊下面的按鈕確認："],
        action: { url: p.url, label: "確認新電子郵件" },
        after: ["連結 24 小時內有效；不確認則不會變更。"],
      },
      en: {
        subject: "Confirm your new email address",
        title: "Confirm your new email",
        lines: [
          "We received a request to change the email of your SCCI internal system account to this address. Use the button below to confirm:",
        ],
        action: { url: p.url, label: "Confirm new email" },
        after: ["The link is valid for 24 hours. Nothing changes until you confirm."],
      },
    })[l],

  emailChanged: (l: AdminLocale, p: { newEmail: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "你的 SCCI 内部系统邮箱已更改",
        title: "邮箱已更改",
        lines: [`你的 SCCI 内部系统账号邮箱已改为 ${p.newEmail}，今后请使用新邮箱登录。`],
      },
      "zh-Hant": {
        subject: "你的 SCCI 內部系統電子郵件已變更",
        title: "電子郵件已變更",
        lines: [`你的 SCCI 內部系統帳號電子郵件已改為 ${p.newEmail}，今後請使用新電子郵件登入。`],
      },
      en: {
        subject: "Your SCCI internal system email was changed",
        title: "Email changed",
        lines: [
          `Your SCCI internal system account email is now ${p.newEmail}. Use it to sign in from now on.`,
        ],
      },
    })[l],

  /** The CSO changed a table so a section of the public data tab cannot update (SPEC-0009 §5.3). */
  csoParseFailed: (l: AdminLocale, p: { view: string; table: string; detail: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "CSO 数据无法更新",
        title: "CSO 数据无法更新",
        lines: [
          `数据页「公开数据」中的「${p.view}」部分无法更新：CSO 表 ${p.table} 的结构与预期不同（${p.detail}）。`,
          "页面会继续显示上次成功获取的数据。请把这封邮件转给开发人员处理。",
        ],
        notice: "同一部分 7 天内只会提醒一次。",
      },
      "zh-Hant": {
        subject: "CSO 資料無法更新",
        title: "CSO 資料無法更新",
        lines: [
          `資料頁「公開資料」中的「${p.view}」部分無法更新：CSO 表 ${p.table} 的結構與預期不同（${p.detail}）。`,
          "頁面會繼續顯示上次成功取得的資料。請將這封郵件轉給開發人員處理。",
        ],
        notice: "同一部分 7 天內只會提醒一次。",
      },
      en: {
        subject: "CSO data cannot be updated",
        title: "CSO data cannot be updated",
        lines: [
          `The "${p.view}" section of the public data tab cannot be updated: CSO table ${p.table} is not as expected (${p.detail}).`,
          "The page keeps showing the data last fetched. Please forward this email to a developer.",
        ],
        notice: "You are told about each section at most once a week.",
      },
    })[l],
};

/** Subscription emails (PRD-0007 §2.2): Simplified Chinese and English only. */
export const subscriptionTemplates = {
  confirmSubscription: (l: "zh-Hans" | "en", p: { url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "请确认订阅爱尔兰华人安全委员会的邮件通知",
        title: "确认订阅",
        lines: [
          "感谢你订阅爱尔兰华人安全委员会（SCCI）的邮件通知。我们会在有活动或重要消息时给你发邮件。",
          "请点击下面的按钮完成订阅：",
        ],
        action: { url: p.url, label: "确认订阅" },
        after: ["链接 7 天内有效。确认之后才会订阅成功；你可以随时通过每封邮件底部的链接退订。"],
        notice: "如果你没有申请订阅，忽略这封邮件即可，你不会收到任何推送。",
      },
      en: {
        subject: "Please confirm your subscription to SCCI updates",
        title: "Confirm your subscription",
        lines: [
          "Thank you for subscribing to email updates from the Safety Committee of Chinese in Ireland (SCCI). We write when there are events or important news.",
          "Please use the button below to confirm:",
        ],
        action: { url: p.url, label: "Confirm subscription" },
        after: [
          "The link is valid for 7 days. You are only subscribed once you confirm, and you can unsubscribe at any time from the link at the bottom of every email.",
        ],
        notice:
          "If you did not ask to subscribe, just ignore this email; you will not receive anything from us.",
      },
    })[l],
};

export type TemplateName = keyof typeof templates;

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Brand colours (apps/web/src/app/globals.css).
const C = {
  brand900: "#0f403b",
  brand700: "#18605a",
  brand500: "#249087",
  brand50: "#f2f9f7",
  page: "#f3f5f4",
  text: "#1f2937",
  muted: "#6b7280",
  line: "#e5e7eb",
};
const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";

const p = (text: string, style = "") =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:${C.text};${style}">${escape(text)}</p>`;

const linked = ([before, link, after]: Linked, url: string) =>
  `${escape(before)}<a href="${escape(url)}" style="color:${C.brand700}">${escape(link)}</a>${escape(after)}`;

/** Plain-text version: the address in brackets after the phrase. */
const linkedText = ([before, link, after]: Linked, url: string, locale: string) =>
  locale === "en" ? `${before}${link} (${url})${after}` : `${before}${link}（${url}）${after}`;

/** Renders a template into the subject, text and HTML of an email. */
export function render(locale: AdminLocale, copy: Copy): { subject: string; text: string; html: string } {
  const ui = UI[locale];
  const after = copy.after ?? [];

  const text = [
    ...copy.lines,
    ...(copy.code ? [`${copy.code.intro}${copy.code.value}`] : []),
    ...(copy.action ? ["", copy.action.url] : []),
    ...(after.length ? ["", ...after] : []),
    "",
    copy.notice ?? linkedText(ui.notYou, contactUrl(locale), locale),
    "",
    ORG[locale],
  ].join("\n");

  const code = copy.code
    ? p(copy.code.intro, "margin-bottom:8px") +
      `<div style="margin:0 0 20px;padding:18px 0;background:${C.brand50};border:1px solid #d5ebe6;border-radius:12px;text-align:center;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${C.brand900}">${escape(copy.code.value)}</div>`
    : "";

  const action = copy.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td style="border-radius:10px;background:${C.brand700}">` +
      `<a href="${escape(copy.action.url)}" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">${escape(copy.action.label)}</a>` +
      `</td></tr></table>` +
      `<p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:${C.muted}">${escape(ui.fallback)}</p>` +
      `<p style="margin:0 0 20px;font-size:13px;line-height:1.6;word-break:break-all"><a href="${escape(copy.action.url)}" style="color:${C.brand700}">${escape(copy.action.url)}</a></p>`
    : "";

  const preheader = copy.lines[0] ?? after[0] ?? copy.title;

  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${FONT}">
<tr><td style="padding:0 4px 16px">
<span style="font-size:18px;font-weight:700;letter-spacing:1px;color:${C.brand700}">SCCI</span>
<span style="padding-left:8px;font-size:13px;color:${C.muted}">${escape(ORG[locale])}</span>
</td></tr>
<tr><td style="background:#ffffff;border-radius:16px;border-top:4px solid ${C.brand500};padding:32px 28px">
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.4;font-weight:700;color:${C.brand900}">${escape(copy.title)}</h1>
${copy.lines.map((line) => p(line)).join("")}
${code}
${action}
${after.map((line) => p(line, `font-size:14px;color:${C.muted}`)).join("")}
<div style="margin-top:8px;padding-top:16px;border-top:1px solid ${C.line}">
<p style="margin:0;font-size:13px;line-height:1.6;color:${C.muted}">${copy.notice ? escape(copy.notice) : linked(ui.notYou, contactUrl(locale))}</p>
</div>
</td></tr>
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:1.6;color:${C.muted};text-align:center">
${escape(ORG[locale])} · scci.ie<br>${escape(ui.auto)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  return { subject: copy.subject, text, html };
}
