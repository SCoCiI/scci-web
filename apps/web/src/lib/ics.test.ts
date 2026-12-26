import { describe, expect, it } from "vitest";
import { buildIcs, escapeText, fold } from "./ics";

describe("calendar file (SPEC-0004 §9.3)", () => {
  const base = {
    uid: "0190-abc@scci.ie",
    start: new Date("2027-07-15T13:00:00Z"),
    end: null,
    title: "Vigil; candles, please",
    location: "GPO · Dublin",
    description: "Line one\nLine two",
    url: "https://scci.ie/en/events/upcoming/2027-07-15-vigil",
    now: new Date("2027-07-01T00:00:00Z"),
  };

  it("uses UTC times and a two-hour default length", () => {
    const ics = buildIcs(base);
    expect(ics).toContain("DTSTART:20270715T130000Z\r\n");
    expect(ics).toContain("DTEND:20270715T150000Z\r\n");
    expect(ics).toContain("UID:0190-abc@scci.ie\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes text values", () => {
    expect(escapeText("a;b,c\\d\ne")).toBe("a\;b\\,c\\\\d\\ne");
    expect(buildIcs(base)).toContain("SUMMARY:Vigil\; candles\\, please");
  });

  it("folds long lines without splitting characters", () => {
    const folded = fold(`SUMMARY:${"悼".repeat(40)}`);
    for (const line of folded.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(`SUMMARY:${"悼".repeat(40)}`);
  });
});
