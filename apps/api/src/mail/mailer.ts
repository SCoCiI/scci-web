import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { createTransport } from "nodemailer";
import { Limiter } from "../lib/limiter.js";

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Defaults to the system sender (no-reply@scci.ie); push emails use news@scci.ie. */
  from?: string;
  /** Extra headers, e.g. List-Unsubscribe (RFC 8058). */
  headers?: Record<string, string>;
}

/** What the sender returns: SES's message ID, used to match bounce and complaint notices. */
export type SendResult = { messageId?: string };

export type Mailer = (mail: OutgoingMail) => Promise<SendResult | void>;

/** All automatic mail together: at most this many per hour (ADR-0004 §8). */
const GLOBAL_HOURLY_LIMIT = 200;

export class MailLimitError extends Error {
  constructor() {
    super("hourly limit for system mail reached");
  }
}

/** SMTP (Mailpit) locally, Amazon SES in production (ADR-0005 §10, SPEC-0003 §8). */
export function createMailer(opts: { from: string; smtpUrl?: string; sesRegion: string }): Mailer {
  const limiter = new Limiter(1);
  const send: Mailer = opts.smtpUrl
    ? smtpSender(opts.from, opts.smtpUrl)
    : sesSender(opts.from, opts.sesRegion);
  return async (mail) => {
    if (limiter.hit("all", GLOBAL_HOURLY_LIMIT, 3600)) throw new MailLimitError();
    return send(mail);
  };
}

/**
 * Bulk push emails (SPEC-0006 §4): not counted against the hourly limit for automatic system mail,
 * since an admin starts them deliberately and the worker paces them.
 */
export function createBulkMailer(opts: { from: string; smtpUrl?: string; sesRegion: string }): Mailer {
  return opts.smtpUrl ? smtpSender(opts.from, opts.smtpUrl) : sesSender(opts.from, opts.sesRegion);
}

function smtpSender(from: string, url: string): Mailer {
  const transport = createTransport(url);
  return async (mail) => {
    const info = await transport.sendMail({ ...mail, from: mail.from ?? from });
    return { messageId: info.messageId };
  };
}

function sesSender(from: string, region: string): Mailer {
  // Credentials come from the environment (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY).
  const client = new SESv2Client({ region });
  return async (mail) => {
    const res = await client.send(
      new SendEmailCommand({
        FromEmailAddress: mail.from ?? from,
        Destination: { ToAddresses: [mail.to] },
        Content: {
          Simple: {
            Subject: { Data: mail.subject, Charset: "UTF-8" },
            Body: {
              Text: { Data: mail.text, Charset: "UTF-8" },
              Html: { Data: mail.html, Charset: "UTF-8" },
            },
            Headers: mail.headers
              ? Object.entries(mail.headers).map(([Name, Value]) => ({ Name, Value }))
              : undefined,
          },
        },
      }),
    );
    return { messageId: res.MessageId };
  };
}
