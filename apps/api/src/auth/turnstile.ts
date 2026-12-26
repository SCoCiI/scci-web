/** Server-side Cloudflare Turnstile check (ADR-0005 §4). */
export type TurnstileVerifier = (token: string | undefined, ip: string | undefined) => Promise<boolean>;

export function createTurnstileVerifier(secret: string): TurnstileVerifier {
  if (secret === "disabled") return async () => true;
  return async (token, ip) => {
    if (!token) return false;
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    try {
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(5000),
      });
      const data = (await res.json()) as { success?: boolean };
      return data.success === true;
    } catch {
      return false;
    }
  };
}
