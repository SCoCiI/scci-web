import "server-only";
import { CSO_VIEWS, type CsoView, type CsoViewResponse } from "@scci/shared";

/**
 * CSO sections of the public data tab, read from the API (SPEC-0009 §6, §8.2) through the Next.js
 * data cache: the data changes at most monthly, so an hour is plenty. The visitor's browser never
 * talks to the CSO.
 */

export const CSO_TAG = "cso";
const apiUrl = () => process.env.API_INTERNAL_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;

/** One section, or null when it is not ready or the API cannot be reached. */
export async function getCsoView<V extends CsoView>(view: V): Promise<CsoViewResponse<V> | null> {
  try {
    const res = await fetch(`${apiUrl()}/api/public/cso/${view}`, {
      next: { revalidate: 3600, tags: [CSO_TAG] },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return (await res.json()) as CsoViewResponse<V>;
  } catch (error) {
    console.warn(`CSO section ${view}: ${(error as Error).message}`);
    return null;
  }
}

export type CsoSections = { [V in CsoView]: CsoViewResponse<V> | null };

export async function getCsoSections(): Promise<CsoSections> {
  const entries = await Promise.all(CSO_VIEWS.map(async (v) => [v, await getCsoView(v)] as const));
  return Object.fromEntries(entries) as CsoSections;
}
