import type { AdminLocale } from "@scci/shared";

/**
 * System email texts (PRD-0004 §13, SPEC-0003 §8): plain text plus a minimal HTML version,
 * no images, no tracking pixels, links not rewritten.
 */

type Copy = { subject: string; lines: string[]; action?: string };

const ORG: Record<AdminLocale, string> = {
  "zh-Hans": "爱尔兰华人安全委员会",
  "zh-Hant": "愛爾蘭華人安全委員會",
  en: "Safety Committee of Chinese in Ireland",
};

const NOT_YOU: Record<AdminLocale, string> = {
  "zh-Hans": "如果这不是你本人的操作，请立即联系管理员。",
  "zh-Hant": "如果這不是你本人的操作，請立即聯絡管理員。",
  en: "If this wasn't you, contact an administrator immediately.",
};

export const templates = {
  invitation: (l: AdminLocale, p: { name: string; inviter: string; url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "邀请你加入 SCCI 后台",
        lines: [
          `${p.name}，你好：`,
          `${p.inviter} 邀请你加入${ORG[l]}的内部后台。`,
          "请在 72 小时内打开下面的链接，设置密码完成激活：",
        ],
        action: p.url,
      },
      "zh-Hant": {
        subject: "邀請你加入 SCCI 後台",
        lines: [
          `${p.name}，你好：`,
          `${p.inviter} 邀請你加入${ORG[l]}的內部後台。`,
          "請在 72 小時內開啟下面的連結，設定密碼完成啟用：",
        ],
        action: p.url,
      },
      en: {
        subject: "You're invited to the SCCI back office",
        lines: [
          `Hi ${p.name},`,
          `${p.inviter} has invited you to the back office of the ${ORG[l]}.`,
          "Open the link below within 72 hours to set your password and activate your account:",
        ],
        action: p.url,
      },
    })[l],

  loginCode: (l: AdminLocale, p: { code: string }): Copy =>
    ({
      "zh-Hans": {
        subject: `登录验证码：${p.code}`,
        lines: [`你的登录验证码是：${p.code}`, "验证码 10 分钟内有效，请勿告诉任何人。"],
      },
      "zh-Hant": {
        subject: `登入驗證碼：${p.code}`,
        lines: [`你的登入驗證碼是：${p.code}`, "驗證碼 10 分鐘內有效，請勿告訴任何人。"],
      },
      en: {
        subject: `Sign-in code: ${p.code}`,
        lines: [`Your sign-in code is: ${p.code}`, "It is valid for 10 minutes. Never share it with anyone."],
      },
    })[l],

  resetPassword: (l: AdminLocale, p: { url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "重置 SCCI 后台密码",
        lines: ["我们收到了重置你后台密码的请求。", "请在 1 小时内打开下面的链接设置新密码："],
        action: p.url,
      },
      "zh-Hant": {
        subject: "重設 SCCI 後台密碼",
        lines: ["我們收到了重設你後台密碼的請求。", "請在 1 小時內開啟下面的連結設定新密碼："],
        action: p.url,
      },
      en: {
        subject: "Reset your SCCI back-office password",
        lines: [
          "We received a request to reset your back-office password.",
          "Open the link below within 1 hour to set a new password:",
        ],
        action: p.url,
      },
    })[l],

  passwordChanged: (l: AdminLocale): Copy =>
    ({
      "zh-Hans": {
        subject: "你的 SCCI 后台密码已修改",
        lines: ["你的后台密码刚刚被修改，其他设备上的登录已全部退出。"],
      },
      "zh-Hant": {
        subject: "你的 SCCI 後台密碼已修改",
        lines: ["你的後台密碼剛剛被修改，其他裝置上的登入已全部登出。"],
      },
      en: {
        subject: "Your SCCI back-office password was changed",
        lines: ["Your back-office password was just changed, and you were signed out on other devices."],
      },
    })[l],

  confirmNewEmail: (l: AdminLocale, p: { url: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "确认你的新邮箱",
        lines: [
          "有人请求把你的 SCCI 后台账号邮箱改为这个地址。",
          "请在 24 小时内打开下面的链接确认；不确认则不会更改：",
        ],
        action: p.url,
      },
      "zh-Hant": {
        subject: "確認你的新電子郵件",
        lines: [
          "有人請求把你的 SCCI 後台帳號電子郵件改為這個地址。",
          "請在 24 小時內開啟下面的連結確認；不確認則不會變更：",
        ],
        action: p.url,
      },
      en: {
        subject: "Confirm your new email address",
        lines: [
          "Someone asked to change the email of your SCCI back-office account to this address.",
          "Open the link below within 24 hours to confirm. Nothing changes until you do:",
        ],
        action: p.url,
      },
    })[l],

  emailChanged: (l: AdminLocale, p: { newEmail: string }): Copy =>
    ({
      "zh-Hans": {
        subject: "你的 SCCI 后台邮箱已更改",
        lines: [`你的后台账号邮箱已改为 ${p.newEmail}，今后请使用新邮箱登录。`],
      },
      "zh-Hant": {
        subject: "你的 SCCI 後台電子郵件已變更",
        lines: [`你的後台帳號電子郵件已改為 ${p.newEmail}，今後請使用新電子郵件登入。`],
      },
      en: {
        subject: "Your SCCI back-office email was changed",
        lines: [`Your back-office account email is now ${p.newEmail}. Use it to sign in from now on.`],
      },
    })[l],
};

export type TemplateName = keyof typeof templates;

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Renders a template into the subject, text and HTML of an email. */
export function render(locale: AdminLocale, copy: Copy): { subject: string; text: string; html: string } {
  const footer = [NOT_YOU[locale], "", ORG[locale]];
  const text = [...copy.lines, ...(copy.action ? ["", copy.action] : []), "", ...footer].join("\n");
  const html = [
    '<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#1f2937">',
    ...copy.lines.map((line) => `<p>${escape(line)}</p>`),
    copy.action ? `<p><a href="${escape(copy.action)}">${escape(copy.action)}</a></p>` : "",
    `<p style="color:#6b7280;font-size:13px">${escape(NOT_YOU[locale])}<br>${escape(ORG[locale])}</p>`,
    "</div>",
  ].join("");
  return { subject: copy.subject, text, html };
}
