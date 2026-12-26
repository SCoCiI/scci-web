import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * Field-level protection of subscriber emails (ADR-0004 §10, SPEC-0006 §2). One master secret,
 * three derived keys: encryption (AES-256-GCM), lookup (HMAC blind index), unsubscribe links.
 */

export interface SubscriberKeys {
  encryption: Buffer;
  lookup: Buffer;
  unsubscribe: Buffer;
}

export function deriveKeys(secretHex: string): SubscriberKeys {
  const master = Buffer.from(secretHex, "hex");
  if (master.length !== 32) throw new Error("SUBSCRIBER_SECRET must be 32 bytes of hex");
  const derive = (info: string) => Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), info, 32));
  return {
    encryption: derive("scci/email-encryption"),
    lookup: derive("scci/email-lookup"),
    unsubscribe: derive("scci/unsubscribe"),
  };
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const b64url = (b: Buffer) => b.toString("base64url");

/** `v1:` + base64(IV ‖ ciphertext ‖ tag). A random IV per value. */
export function encryptEmail(keys: SubscriberKeys, email: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys.encryption, iv);
  const data = Buffer.concat([cipher.update(normalizeEmail(email), "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, data, cipher.getAuthTag()]).toString("base64")}`;
}

/** Throws if the value was altered or another key was used. */
export function decryptEmail(keys: SubscriberKeys, value: string): string {
  if (!value.startsWith("v1:")) throw new Error("unknown encryption version");
  const raw = Buffer.from(value.slice(3), "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", keys.encryption, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString(
    "utf8",
  );
}

/** Blind index: the same email always gives the same value, which cannot be turned back into it. */
export const emailLookup = (keys: SubscriberKeys, email: string) =>
  createHmac("sha256", keys.lookup).update(normalizeEmail(email)).digest("hex");

/** Unsubscribe link token for a subscriber, optionally tied to the push it came with. No expiry. */
export function unsubscribeToken(keys: SubscriberKeys, subscriberId: string, pushId: string | null): string {
  const payload = b64url(Buffer.from(`${subscriberId}.${pushId ?? ""}`));
  return `${payload}.${b64url(createHmac("sha256", keys.unsubscribe).update(payload).digest())}`;
}

export function verifyUnsubscribeToken(
  keys: SubscriberKeys,
  token: string,
): { subscriberId: string; pushId: string | null } | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", keys.unsubscribe).update(payload).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const [subscriberId, pushId] = Buffer.from(payload, "base64url").toString("utf8").split(".");
  if (!subscriberId || !/^[0-9a-f-]{36}$/.test(subscriberId)) return null;
  return { subscriberId, pushId: pushId || null };
}

/** A random confirmation token and the hash stored in its place. */
export function newConfirmToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
