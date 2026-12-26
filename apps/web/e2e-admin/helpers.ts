import { execFileSync } from "node:child_process";
import { ADMIN_URL } from "../playwright.admin.config";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:8025";

export const uniqueEmail = (label: string) =>
  `${label}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}@example.test`;

/** Invites a volunteer through the maintenance script, as an operator would. */
export function inviteVolunteer(email: string, name = "端到端测试", locale = "zh-Hans") {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@scci/api",
      "exec",
      "tsx",
      "--env-file-if-exists=../../.env",
      "scripts/invite-user.ts",
      email,
      name,
      "--operator",
      "e2e",
      "--locale",
      locale,
    ],
    { env: { ...process.env, ADMIN_ORIGIN: ADMIN_URL }, stdio: "pipe" },
  );
}

/** Waits for an email to `to` and returns the first capture group of `pattern` in its text. */
export async function fromMail(to: string, pattern: RegExp, after = 0): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=10`);
    const list = (await res.json()) as { messages?: { ID: string; Created: string }[] };
    for (const m of list.messages ?? []) {
      if (new Date(m.Created).getTime() < after) continue;
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as { Text: string };
      const hit = pattern.exec(full.Text);
      if (hit?.[1]) return hit[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no email to ${to} matching ${pattern}`);
}

export const PASSWORD = "a long and memorable sentence";
