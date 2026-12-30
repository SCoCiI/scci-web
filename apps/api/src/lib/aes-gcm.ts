import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Field-level encryption (ADR-0004 §5, §10): AES-256-GCM with a random 12-byte IV per value,
 * stored as `v1:` + base64(IV ‖ ciphertext ‖ tag). Shared by subscriber emails and incident narratives.
 */

/** A 32-byte key derived from a master secret (64 hex characters) for one purpose. */
export function deriveKey(secretHex: string, info: string, name: string): Buffer {
  const master = Buffer.from(secretHex, "hex");
  if (master.length !== 32) throw new Error(`${name} must be 32 bytes of hex`);
  return Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), info, 32));
}

export function encrypt(key: Buffer, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, data, cipher.getAuthTag()]).toString("base64")}`;
}

/** Throws if the value was altered or another key was used. */
export function decrypt(key: Buffer, value: string): string {
  if (!value.startsWith("v1:")) throw new Error("unknown encryption version");
  const raw = Buffer.from(value.slice(3), "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString(
    "utf8",
  );
}
