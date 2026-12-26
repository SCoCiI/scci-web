import { describe, expect, it } from "vitest";
import {
  dublinDate,
  effectiveEndsAt,
  eventSlug,
  fromDublinLocal,
  missingEventFields,
  slugName,
  suggestEventSlug,
  toDublinLocal,
} from "./events";

describe("Irish time (SPEC-0004 §4.3)", () => {
  it("converts wall-clock times in winter and summer", () => {
    expect(fromDublinLocal("2027-01-15T14:00").toISOString()).toBe("2027-01-15T14:00:00.000Z");
    expect(fromDublinLocal("2027-07-15T14:00").toISOString()).toBe("2027-07-15T13:00:00.000Z");
    expect(toDublinLocal(new Date("2027-07-15T13:00:00Z"))).toBe("2027-07-15T14:00");
  });

  it("handles the days the clocks change", () => {
    // 28 March 2027: 01:00 GMT becomes 02:00 IST; 01:30 does not exist.
    expect(fromDublinLocal("2027-03-28T01:30").toISOString()).toBe("2027-03-28T01:30:00.000Z");
    expect(fromDublinLocal("2027-03-28T03:00").toISOString()).toBe("2027-03-28T02:00:00.000Z");
    // 31 October 2027: 01:30 happens twice; the first one (IST) is used.
    expect(fromDublinLocal("2027-10-31T01:30").toISOString()).toBe("2027-10-31T00:30:00.000Z");
  });

  it("uses the Irish calendar date", () => {
    expect(dublinDate(new Date("2027-07-15T23:30:00Z"))).toBe("2027-07-16");
    expect(dublinDate(new Date("2027-01-15T23:30:00Z"))).toBe("2027-01-15");
  });

  it("an event without an end time ends at 23:59:59 Irish time on its start day", () => {
    const end = new Date("2027-07-15T20:00:00Z");
    expect(effectiveEndsAt(new Date("2027-07-15T13:00:00Z"), end)).toBe(end);
    expect(effectiveEndsAt(new Date("2027-07-15T13:00:00Z"), null).toISOString()).toBe(
      "2027-07-15T22:59:59.999Z",
    );
    expect(effectiveEndsAt(new Date("2027-01-15T13:00:00Z"), null).toISOString()).toBe(
      "2027-01-15T23:59:59.999Z",
    );
  });
});

describe("event paths (SPEC-0004 §4.4)", () => {
  it("makes lowercase ASCII words from a title", () => {
    expect(slugName("Vigil for Jacky at the GPO", 49)).toBe("vigil-for-jacky-at-the-gpo");
    expect(slugName("Café  Éire — Ceol!", 49)).toBe("cafe-eire-ceol");
    expect(slugName("悼念集会", 49)).toBe("");
  });

  it("cuts long titles at a word boundary", () => {
    expect(slugName("one two three", 9)).toBe("one-two");
    expect(slugName("one two three", 7)).toBe("one-two");
    expect(slugName("abcdefghij", 5)).toBe("abcde");
  });

  it("keeps the date part in line with the start date", () => {
    expect(eventSlug("2027-01-15", "dublin-vigil")).toBe("2027-01-15-dublin-vigil");
    expect(eventSlug("2027-01-16", "2027-01-15-dublin-vigil")).toBe("2027-01-16-dublin-vigil");
    expect(eventSlug("2027-01-15", "Dublin Vigil")).toBeNull();
    expect(eventSlug("2027-01-15", "a".repeat(50))).toBeNull();
  });

  it("suggests a placeholder while the English title is empty", () => {
    expect(suggestEventSlug("2027-01-15", "Vigil", () => "x1y2z3")).toBe("2027-01-15-vigil");
    expect(suggestEventSlug("2027-01-15", "", () => "x1y2z3")).toBe("2027-01-15-event-x1y2z3");
  });
});

describe("completeness (SPEC-0004 §6.1)", () => {
  const t = { title: "T", place: "P", summary: "S", body: "", posterAlt: "" };
  const base = {
    startsAt: new Date("2027-01-15T14:00:00Z"),
    endsAt: null,
    city: "dublin",
    hasPoster: false,
    translations: { en: t, "zh-Hans": t },
  };

  it("passes when English and Simplified Chinese are filled in", () => {
    expect(missingEventFields(base)).toEqual([]);
  });

  it("lists every missing field", () => {
    expect(
      missingEventFields({
        ...base,
        city: null,
        endsAt: new Date("2027-01-15T13:00:00Z"),
        hasPoster: true,
        translations: { en: { ...t, title: " " }, ja: t },
      }),
    ).toEqual(["endsAt", "city", "translations.zh-Hans", "title.en", "posterAlt.en", "posterAlt.ja"]);
  });
});
