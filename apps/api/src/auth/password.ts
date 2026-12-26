import { createHash } from "node:crypto";

/** Password rules (PRD-0004 §8). */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

export type PasswordProblem = "TOO_SHORT" | "TOO_LONG" | "SAME_AS_EMAIL" | "COMPROMISED";

export function checkPasswordRules(password: string, email: string): PasswordProblem | null {
  if ([...password].length < PASSWORD_MIN) return "TOO_SHORT";
  if ([...password].length > PASSWORD_MAX) return "TOO_LONG";
  if (password.trim().toLowerCase() === email.trim().toLowerCase()) return "SAME_AS_EMAIL";
  return null;
}

/** Returns true when the password appears in a known breach. */
export type BreachChecker = (password: string) => Promise<boolean>;

/**
 * Have I Been Pwned range API (k-anonymity: only the first 5 hex characters of the SHA-1 leave
 * the server). Fails open: if the service is unreachable the password is accepted and a
 * warning is logged, so volunteers are never blocked by an outside outage (SPEC-0003 §5.4).
 */
export function createBreachChecker(enabled: boolean, warn: (message: string) => void): BreachChecker {
  if (!enabled) return async () => false;
  return async (password) => {
    const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);
    try {
      const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
        headers: { "Add-Padding": "true", "User-Agent": "scci-web" },
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const text = await res.text();
      return text.split("\n").some((line) => {
        const [hash, count] = line.trim().split(":");
        return hash === suffix && Number(count) > 0;
      });
    } catch (error) {
      warn(`password breach check unavailable, accepting password: ${String(error)}`);
      return false;
    }
  };
}

/** Full check used by activation, reset and change of password. */
export async function validateNewPassword(
  password: string,
  email: string,
  isBreached: BreachChecker,
): Promise<PasswordProblem | null> {
  return checkPasswordRules(password, email) ?? ((await isBreached(password)) ? "COMPROMISED" : null);
}
