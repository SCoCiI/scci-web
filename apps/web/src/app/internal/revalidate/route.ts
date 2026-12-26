import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { EVENTS_TAG } from "@/lib/events-db";

/**
 * Called by the API after events change (ADR-0002 §10, SPEC-0004 §9.2). Reachable only inside the
 * Docker network: Nginx answers /internal/* with 404, and the proxy leaves this path alone.
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = request.headers.get("x-revalidate-secret") ?? "";
  if (
    !secret ||
    given.length !== secret.length ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(secret))
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  revalidateTag(EVENTS_TAG, { expire: 0 });
  return Response.json({ ok: true });
}
