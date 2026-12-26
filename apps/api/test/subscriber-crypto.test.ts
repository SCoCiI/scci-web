import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptEmail,
  deriveKeys,
  emailLookup,
  encryptEmail,
  unsubscribeToken,
  verifyUnsubscribeToken,
} from "../src/subscribers/crypto.js";

// ADR-0004 §10, SPEC-0006 §2
const keys = deriveKeys(randomBytes(32).toString("hex"));
const other = deriveKeys(randomBytes(32).toString("hex"));
const id = "0190f0aa-0000-7000-8000-000000000001";

describe("subscriber email protection", () => {
  it("encrypts with a fresh IV each time and decrypts back", () => {
    const a = encryptEmail(keys, " Someone@Example.ie ");
    const b = encryptEmail(keys, "someone@example.ie");
    expect(a).not.toBe(b);
    expect(a).not.toContain("example");
    expect(decryptEmail(keys, a)).toBe("someone@example.ie");
  });

  it("detects tampering and the wrong key", () => {
    const value = encryptEmail(keys, "someone@example.ie");
    const raw = Buffer.from(value.slice(3), "base64");
    raw[14]! ^= 1;
    expect(() => decryptEmail(keys, `v1:${raw.toString("base64")}`)).toThrow();
    expect(() => decryptEmail(other, value)).toThrow();
  });

  it("the lookup value ignores case and spaces but depends on the key", () => {
    expect(emailLookup(keys, "A@B.ie ")).toBe(emailLookup(keys, "a@b.ie"));
    expect(emailLookup(keys, "a@b.ie")).not.toBe(emailLookup(other, "a@b.ie"));
    expect(emailLookup(keys, "a@b.ie")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("unsubscribe tokens carry the subscriber and push, and cannot be forged", () => {
    const push = "0190f0aa-0000-7000-8000-000000000002";
    expect(verifyUnsubscribeToken(keys, unsubscribeToken(keys, id, push))).toEqual({
      subscriberId: id,
      pushId: push,
    });
    expect(verifyUnsubscribeToken(keys, unsubscribeToken(keys, id, null))).toEqual({
      subscriberId: id,
      pushId: null,
    });
    expect(verifyUnsubscribeToken(other, unsubscribeToken(keys, id, null))).toBeNull();
    const [, sig] = unsubscribeToken(keys, id, null).split(".");
    const forged = Buffer.from(`${id.replace("1", "9")}.`).toString("base64url");
    expect(verifyUnsubscribeToken(keys, `${forged}.${sig}`)).toBeNull();
    expect(verifyUnsubscribeToken(keys, "garbage")).toBeNull();
  });
});
