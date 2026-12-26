/**
 * Tells Next.js that public event pages are stale (ADR-0002 §10, SPEC-0004 §9.2). Called after the
 * transaction commits; a failure is only logged because the pages also expire every hour.
 */
export type Revalidate = () => Promise<void>;

export function createRevalidator(
  webUrl: string | undefined,
  secret: string | undefined,
  warn: (message: string) => void,
): Revalidate {
  if (!webUrl || !secret) return async () => {};
  return async () => {
    try {
      const res = await fetch(`${webUrl}/internal/revalidate`, {
        method: "POST",
        headers: { "x-revalidate-secret": secret },
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) warn(`revalidate: HTTP ${res.status}`);
    } catch (error) {
      warn(`revalidate: ${(error as Error).message}`);
    }
  };
}
