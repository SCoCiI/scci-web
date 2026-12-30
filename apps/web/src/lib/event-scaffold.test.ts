import { describe, expect, it } from "vitest";
import {
  checkExport,
  eventTs,
  identifierOf,
  irishDate,
  mdxEscape,
  registerDetail,
  registerEvent,
  type ExportedEvent,
} from "./event-scaffold";

const text = (title: string) => ({ title, place: "GPO", summary: "Short", body: "Hi", posterAlt: "Poster" });
const sample: ExportedEvent = {
  format: "scci-event/1",
  slug: "2031-07-16-vigil",
  startsAt: "2031-07-15T23:30:00.000Z",
  endsAt: null,
  city: "dublin",
  address: null,
  mapUrl: null,
  registrationUrl: null,
  poster: null,
  translations: { en: text("Vigil"), "zh-Hans": text("悼念") },
};

describe("event:scaffold (SPEC-0004 §12)", () => {
  it("checks the export", () => {
    expect(checkExport(sample)).toBeNull();
    expect(checkExport({ ...sample, format: "x" })).toMatch(/not an export/);
    expect(checkExport({ ...sample, slug: "../etc" })).toMatch(/path/);
    expect(checkExport({ ...sample, translations: { "zh-Hans": text("x") } })).toMatch(/English/);
  });

  it("uses the date in Ireland and a readable import name", () => {
    expect(irishDate(sample.startsAt)).toBe("2031-07-16");
    expect(irishDate("2031-01-15T23:30:00Z")).toBe("2031-01-15");
    expect(identifierOf("2026-12-12-dublin-vigil")).toBe("dublinVigil20261212");
    expect(identifierOf("2026-12-12-3rd-vigil")).toBe("e3rdVigil20261212");
  });

  it("escapes what MDX would read as code or tags", () => {
    expect(mdxEscape("a {b} <c> \\{d")).toBe("a \\{b\\} \\<c> \\{d");
    expect(mdxEscape("[x](https://a.ie/?q={1})")).toBe("[x](https://a.ie/?q=\\{1\\})");
  });

  it("fills every list language, copying English where the event has none", () => {
    const out = eventTs(sample, ["en", "ga", "zh-Hans"], null);
    expect(out).toContain('date: "2031-07-16"');
    expect(out).toContain('"zh-Hans": {\n      title: "悼念"');
    expect(out).toContain('"ga": { // TODO: translate (copied from English)\n      title: "Vigil"');
    expect(out).toContain("TODO: the event had no poster");
  });

  it("adds the event to both content indexes once", () => {
    const index = `import type { PastEvent } from "../../src/lib/events";
import { event as a20261212 } from "./2026-12-12-a/event";

/** All past events (PRD-0003). Add new events here. */
export const PAST_EVENTS: PastEvent[] = [a20261212];
`;
    const once = registerEvent(index, sample.slug);
    expect(once).toContain('import { event as vigil20310716 } from "./2031-07-16-vigil/event";\n\n');
    expect(once).toContain("= [a20261212, vigil20310716];");
    expect(registerEvent(once, sample.slug)).toBe(once);

    const details = `import type { EventDetail } from "../../src/lib/event-detail";
import { detail as a20261212 } from "./2026-12-12-a/detail";

/** Custom detail pages, keyed by slug. */
export const EVENT_DETAILS: Record<string, EventDetail> = {
  [a20261212.slug]: a20261212,
};
`;
    const d = registerDetail(details, sample.slug);
    expect(d).toContain("  [a20261212.slug]: a20261212,\n  [vigil20310716.slug]: vigil20310716,\n};");
    expect(registerDetail(d, sample.slug)).toBe(d);
  });
});
