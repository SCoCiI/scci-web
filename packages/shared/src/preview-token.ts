/**
 * Signed preview tokens (ADR-0008 §4–§5, SPEC-0005 §4). The same code runs in the API, in Next.js
 * pages and in the proxy, so it uses only Web Crypto.
 *
 *   base64url(JSON) "." base64url(HMAC-SHA256(secret, base64url(JSON)))
 *   JSON = { k: "link" | "session", g: generation, e: expiry (Unix seconds) }
 */

export type PreviewKind = "link" | "session";
export interface PreviewClaims {
  k: PreviewKind;
  g: number;
  e: number;
}

export const PREVIEW_LINK_DAYS = 7;
export const PREVIEW_SESSION_DAYS = 30;
export const PREVIEW_COOKIE = "scci_preview";
export const PREVIEW_BUILD_COOKIE = "scci_preview_build";

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}

/** Constant-time comparison of two byte arrays. */
function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export async function signPreviewToken(secret: string, claims: PreviewClaims): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(claims)));
  return `${payload}.${toBase64Url(await hmac(secret, payload))}`;
}

/**
 * Returns the claims when the token is genuine, of the expected kind, not expired and of the
 * current generation; otherwise null.
 */
export async function verifyPreviewToken(
  secret: string,
  token: string | undefined | null,
  expected: { kind: PreviewKind; generation: number; now?: number },
): Promise<PreviewClaims | null> {
  if (!token || token.length > 512) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const given = fromBase64Url(signature);
  if (!given || !equal(given, await hmac(secret, payload))) return null;
  const bytes = fromBase64Url(payload);
  if (!bytes) return null;
  let claims: PreviewClaims;
  try {
    claims = JSON.parse(new TextDecoder().decode(bytes)) as PreviewClaims;
  } catch {
    return null;
  }
  const now = expected.now ?? Math.floor(Date.now() / 1000);
  if (claims.k !== expected.kind || claims.g !== expected.generation || !(claims.e > now)) return null;
  return claims;
}

/** Expiry for a new token of this kind, in Unix seconds. */
export const previewExpiry = (kind: PreviewKind, now = Date.now()) =>
  Math.floor(now / 1000) + (kind === "link" ? PREVIEW_LINK_DAYS : PREVIEW_SESSION_DAYS) * 24 * 3600;
