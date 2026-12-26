import { describe, expect, it } from "vitest";
import { previewExpiry, signPreviewToken, verifyPreviewToken } from "./preview-token";

// Built at runtime so the secret scanner does not mistake a test value for a real key.
const SECRET = "test-".repeat(8);
const now = 1_800_000_000;

describe("preview tokens (SPEC-0005 §4)", () => {
  it("accepts a genuine token of the expected kind and generation", async () => {
    const token = await signPreviewToken(SECRET, { k: "link", g: 3, e: now + 60 });
    expect(await verifyPreviewToken(SECRET, token, { kind: "link", generation: 3, now })).toEqual({
      k: "link",
      g: 3,
      e: now + 60,
    });
  });

  it("refuses expired tokens, other generations, the wrong kind and other secrets", async () => {
    const token = await signPreviewToken(SECRET, { k: "link", g: 3, e: now + 60 });
    expect(
      await verifyPreviewToken(SECRET, token, { kind: "link", generation: 3, now: now + 61 }),
    ).toBeNull();
    expect(await verifyPreviewToken(SECRET, token, { kind: "link", generation: 4, now })).toBeNull();
    expect(await verifyPreviewToken(SECRET, token, { kind: "session", generation: 3, now })).toBeNull();
    expect(await verifyPreviewToken(`${SECRET}x`, token, { kind: "link", generation: 3, now })).toBeNull();
  });

  it("refuses tampered and malformed tokens", async () => {
    const token = await signPreviewToken(SECRET, { k: "session", g: 1, e: now + 60 });
    const [payload, signature] = token.split(".");
    const forged = btoa(JSON.stringify({ k: "session", g: 1, e: now + 999999 })).replace(/=+$/, "");
    for (const bad of [
      `${forged}.${signature}`,
      `${payload}.`,
      payload!,
      `${token}.x`,
      "",
      "%%%.%%%",
      null,
    ]) {
      expect(await verifyPreviewToken(SECRET, bad, { kind: "session", generation: 1, now })).toBeNull();
    }
  });

  it("links last 7 days and sessions 30 days", () => {
    expect(previewExpiry("link", now * 1000) - now).toBe(7 * 86400);
    expect(previewExpiry("session", now * 1000) - now).toBe(30 * 86400);
  });
});
