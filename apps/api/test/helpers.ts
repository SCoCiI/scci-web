import { buildApp } from "../src/app.js";
import { inviteUser } from "../src/auth/invitations.js";
import { loadConfig } from "../src/config.js";
import { createDb } from "../src/lib/db.js";
import type { OutgoingMail } from "../src/mail/mailer.js";

export const ORIGIN = "http://admin.test";
export const db = createDb(process.env.DATABASE_URL ?? "");

/** Passwords the fake breach checker treats as leaked. */
export const BREACHED = new Set(["correct horse battery staple"]);

export const config = loadConfig({
  ...process.env,
  NODE_ENV: "test",
  ADMIN_ORIGIN: ORIGIN,
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
  TURNSTILE_SECRET_KEY: "disabled",
  PASSWORD_BREACH_CHECK: "off",
});

/** A test app whose outgoing mail is captured instead of sent. */
export async function testApp() {
  const outbox: OutgoingMail[] = [];
  const { app, auth } = await buildApp({
    config,
    db,
    logger: false,
    mailer: async (mail) => {
      outbox.push(mail);
    },
    isBreached: async (password) => BREACHED.has(password),
    verifyTurnstile: async () => true,
  });
  return { app, auth, outbox };
}

let counter = 0;
/** A unique email address per test run. */
export const uniqueEmail = (label: string) =>
  `${label}-${Date.now().toString(36)}-${(counter++).toString(36)}@example.test`;

/** Minimal cookie jar for app.inject. */
export class Jar {
  private cookies = new Map<string, string>();

  store(setCookie: string | string[] | undefined) {
    for (const line of [setCookie ?? []].flat()) {
      const [pair, ...attrs] = line.split(";");
      const [name, ...rest] = pair!.split("=");
      const value = rest.join("=");
      const expired = attrs.some((a) => /max-age=0/i.test(a)) || value === "";
      if (expired) this.cookies.delete(name!.trim());
      else this.cookies.set(name!.trim(), value);
    }
  }

  header(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  has(prefix: string): boolean {
    return [...this.cookies.keys()].some((k) => k.includes(prefix));
  }
}

/** Extracts the activation token or reset token from a captured email. */
export const tokenFrom = (mail: OutgoingMail) => /token=([^\s&"]+)/.exec(mail.text)?.[1] ?? "";
export const codeFrom = (mail: OutgoingMail) => /(\d{6})/.exec(mail.subject)?.[1] ?? "";

export async function invite(
  outbox: OutgoingMail[],
  email: string,
  role?: "volunteer" | "admin" | "super_admin",
) {
  const { userId } = await inviteUser(db, async (m) => void outbox.push(m), ORIGIN, {
    email,
    name: "Test Volunteer",
    locale: "en",
    role,
    inviter: { id: null, label: "test", displayName: "Test Admin" },
  });
  return { userId, token: decodeURIComponent(tokenFrom(outbox.at(-1)!)) };
}
