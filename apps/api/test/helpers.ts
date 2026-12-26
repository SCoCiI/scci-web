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
  const revalidations: number[] = [];
  const { app, auth } = await buildApp({
    config,
    db,
    logger: false,
    mailer: async (mail) => {
      outbox.push(mail);
    },
    isBreached: async (password) => BREACHED.has(password),
    verifyTurnstile: async () => true,
    revalidate: async () => {
      revalidations.push(Date.now());
    },
  });
  return { app, auth, outbox, revalidations };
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

export const PASSWORD = "a long and memorable sentence";
type TestApp = Awaited<ReturnType<typeof testApp>>;

/** Invites, activates and signs in a user with the given role. Returns its cookie jar. */
export async function signedInUser(t: TestApp, role: "volunteer" | "admin" | "super_admin" = "volunteer") {
  const email = uniqueEmail(role);
  const { userId, token } = await invite(t.outbox, email, role);
  const jar = new Jar();
  const headers = () => ({ origin: ORIGIN, cookie: jar.header() });
  const activated = await t.app.inject({
    method: "POST",
    url: "/api/auth/activate",
    payload: { token, password: PASSWORD },
    headers: headers(),
  });
  jar.store(activated.headers["set-cookie"]);
  await t.app.inject({
    method: "POST",
    url: "/api/auth/two-factor/send-otp",
    payload: {},
    headers: headers(),
  });
  const code = codeFrom(t.outbox.at(-1)!);
  const verified = await t.app.inject({
    method: "POST",
    url: "/api/auth/two-factor/verify-otp",
    payload: { code },
    headers: headers(),
  });
  jar.store(verified.headers["set-cookie"]);
  const call = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) =>
    t.app.inject({ method, url, payload, headers: headers() });
  return { email, userId, jar, call };
}
