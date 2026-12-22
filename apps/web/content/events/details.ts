import type { EventDetail } from "../../src/lib/event-detail";
import { detail as dublinVigil20261212 } from "./2026-12-12-dublin-vigil/detail";

/** Custom detail pages, keyed by slug. */
export const EVENT_DETAILS: Record<string, EventDetail> = {
  [dublinVigil20261212.slug]: dublinVigil20261212,
};
