import { decrypt, deriveKey, encrypt } from "../lib/aes-gcm.js";

/** Incident narratives are encrypted with their own key (SPEC-0007 §3). */
export const narrativeKey = (secretHex: string) =>
  deriveKey(secretHex, "scci/incident-narrative", "INCIDENT_SECRET");

export const encryptNarrative = (key: Buffer, text: string) => encrypt(key, text);
export const decryptNarrative = (key: Buffer, value: string) => decrypt(key, value);
