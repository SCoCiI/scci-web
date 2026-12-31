import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { CSO_TAG } from "@/lib/data/cso";
import { EVENTS_TAG } from "@/lib/events-db";

/** Tag of the cached flag states (SPEC-0005 §6.1). */
const FLAGS_TAG = "flags";

/**
 * Called by the API after events or flags change, and by the deploy script after start-up
 * (ADR-0002 §10, SPEC-0004 §9.2, SPEC-0005 §6.4). Reachable only inside the Docker network: Nginx
 * answers /internal/* with 404, and the proxy leaves this path alone.
 *
 * Body `{ "scope": "events" }` (default) refreshes event data; `"all"` also refreshes the flag
 * states and the CSO sections, and regenerates every page, since a flag can change what any page
 * shows.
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
  const body = (await request.json().catch(() => ({}))) as { scope?: string };
  revalidateTag(EVENTS_TAG, { expire: 0 });
  if (body.scope === "all") {
    revalidateTag(FLAGS_TAG, { expire: 0 });
    revalidateTag(CSO_TAG, { expire: 0 });
    revalidatePath("/", "layout");
  }
  return Response.json({ ok: true, scope: body.scope === "all" ? "all" : "events" });
}
