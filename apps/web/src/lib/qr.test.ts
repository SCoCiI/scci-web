import { describe, expect, it } from "vitest";
import { qrSvg } from "./qr";

describe("QR codes (SPEC-0010 §3.4)", () => {
  it("draws a link as SVG, the same every time", async () => {
    const svg = await qrSvg("https://chat.whatsapp.com/example");
    expect(svg).toMatch(/^<svg aria-hidden="true" [^>]*viewBox="0 0 \d+ \d+"/);
    expect(svg).toContain('fill="#ffffff"');
    expect(await qrSvg("https://chat.whatsapp.com/example")).toBe(svg);
    expect(await qrSvg("https://chat.whatsapp.com/other")).not.toBe(svg);
  });

  it("refuses an empty link", async () => {
    await expect(qrSvg("")).rejects.toThrow(/empty/);
  });
});
