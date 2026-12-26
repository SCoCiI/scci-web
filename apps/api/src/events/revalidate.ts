/**
 * Tells Next.js that public event pages are stale (ADR-0002 §10, SPEC-0004 §9.2). Called after the
 * transaction commits; a failure is only logged because the pages also expire every hour.
 */
/** "events": event data changed; "all": flags changed, so every page may differ. */
export type RevalidateScope = "events" | "all";
export type Revalidate = (scope?: RevalidateScope) => Promise<void>;

export function createRevalidator(
  webUrl: string | undefined,
  secret: string | undefined,
  warn: (message: string) => void,
): Revalidate {
  if (!webUrl || !secret) return async () => {};
  return async (scope = "events") => {
    try {
      const res = await fetch(`${webUrl}/internal/revalidate`, {
        method: "POST",
        headers: { "x-revalidate-secret": secret, "content-type": "application/json" },
        body: JSON.stringify({ scope }),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) warn(`revalidate: HTTP ${res.status}`);
    } catch (error) {
      warn(`revalidate: ${(error as Error).message}`);
    }
  };
}
