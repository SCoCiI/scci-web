import "server-only";
import {
  ALL_FLAGS_OFF,
  PREVIEW_COOKIE,
  verifyPreviewToken,
  type FeatureFlag,
  type FlagState,
} from "@scci/shared";
import { cookies, draftMode } from "next/headers";

/**
 * Feature flags on the public site (ADR-0008, SPEC-0005 §6). Flag states come from the API through
 * the Next.js data cache (tag `flags`, refreshed when a flag changes and after each deploy). Anything
 * that goes wrong means "off".
 */

export const FLAGS_TAG = "flags";

interface FlagData {
  flags: Record<FeatureFlag, FlagState>;
  previewGeneration: number;
}

const apiUrl = () => process.env.API_INTERNAL_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;

async function fetchFlags(init: RequestInit): Promise<FlagData> {
  try {
    const res = await fetch(`${apiUrl()}/api/public/flags`, { ...init, signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as FlagData;
    return { flags: { ...ALL_FLAGS_OFF, ...data.flags }, previewGeneration: data.previewGeneration };
  } catch {
    // No API at build time, or it is down: every feature off (fail-closed, ADR-0008 §2).
    return { flags: { ...ALL_FLAGS_OFF }, previewGeneration: -1 };
  }
}

/** Cached flag states for rendering pages. */
export const getFlags = () => fetchFlags({ next: { revalidate: 3600, tags: [FLAGS_TAG] } });

/** Uncached, for opening and renewing a preview, where an old generation must not slip through. */
export const getFreshFlags = () => fetchFlags({ cache: "no-store" });

export type PreviewStatus = "none" | "active" | "invalid";

/**
 * Whether this request is in preview mode. Cookies are read only when Draft Mode is on, so ordinary
 * visitors' pages stay static.
 */
export async function getPreviewStatus(): Promise<PreviewStatus> {
  if (!(await draftMode()).isEnabled) return "none";
  const secret = process.env.PREVIEW_SECRET;
  const token = (await cookies()).get(PREVIEW_COOKIE)?.value;
  const { previewGeneration } = await getFlags();
  if (!secret || previewGeneration < 0) return "invalid";
  const valid = await verifyPreviewToken(secret, token, { kind: "session", generation: previewGeneration });
  return valid ? "active" : "invalid";
}

/** On for everyone, limited for testers in an active preview, otherwise hidden (PRD-0006 §2). */
export async function isFeatureVisible(key: FeatureFlag): Promise<boolean> {
  const state = (await getFlags()).flags[key];
  if (state === "on") return true;
  if (state === "limited") return (await getPreviewStatus()) === "active";
  return false;
}
