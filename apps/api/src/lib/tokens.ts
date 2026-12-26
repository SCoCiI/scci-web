import { createHash, randomBytes } from "node:crypto";

/** A new random single-use token (32 bytes, base64url) and the hash stored in the database. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");
