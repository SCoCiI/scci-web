/** Fetches one CSO table as JSON-stat 2.0 (SPEC-0009 §2, §5.1). No key is needed. */

const BASE = "https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset";
const TIMEOUT_MS = 60_000;
const MAX_BYTES = 10 * 1024 * 1024;

export class CsoFetchError extends Error {
  constructor(
    readonly table: string,
    /** "network", "timeout", "too_large" or "http_<status>" */
    readonly code: string,
  ) {
    super(`${table}: ${code}`);
  }
}

export type FetchTable = (table: string) => Promise<unknown>;

export const fetchCsoTable: FetchTable = async (table) => {
  if (!/^[A-Z0-9]+$/.test(table)) throw new CsoFetchError(table, "bad_table");
  let res: Response;
  try {
    res = await fetch(`${BASE}/${table}/JSON-stat/2.0/en`, {
      headers: { accept: "application/json", "user-agent": "scci-web (+https://scci.ie)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new CsoFetchError(table, (error as Error).name === "TimeoutError" ? "timeout" : "network");
  }
  if (!res.ok) throw new CsoFetchError(table, `http_${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new CsoFetchError(table, "too_large");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new CsoFetchError(table, "too_large");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Valid HTTP but not JSON: CSO changed something, which a developer has to look at.
    return null;
  }
};
