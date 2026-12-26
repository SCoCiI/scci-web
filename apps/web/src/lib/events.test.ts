import { describe, expect, it } from "vitest";
import { PUBLIC_LOCALE_CODES } from "@scci/shared";
import { PAST_EVENTS } from "../../content/events";
import { applyListQuery, mergePastEvents, PAGE_SIZE, parseListQuery, type PastEventListItem } from "./events";

const item = (slug: string, date: string, place: string): PastEventListItem => ({
  slug,
  date,
  place,
  placeName: place,
  title: slug,
  venue: place,
  summary: "",
  cover: { src: "/x.jpg", width: 3, height: 2, alt: "" },
});

const items = [
  item("a", "2026-12-12", "dublin"),
  item("b", "2026-12-19", "cork"),
  item("c", "2027-01-05", "dublin"),
];

describe("parseListQuery", () => {
  it("falls back to defaults for missing or invalid values", () => {
    expect(parseListQuery(new URLSearchParams("sort=x&page=-3"))).toEqual({
      sort: "newest",
      place: null,
      page: 1,
    });
  });
  it("reads sort, place and page", () => {
    expect(parseListQuery(new URLSearchParams("sort=oldest&place=cork&page=2"))).toEqual({
      sort: "oldest",
      place: "cork",
      page: 2,
    });
  });
});

describe("applyListQuery", () => {
  it("sorts newest first by default", () => {
    const r = applyListQuery(items, { sort: "newest", place: null, page: 1 });
    expect(r.items.map((e) => e.slug)).toEqual(["c", "b", "a"]);
  });
  it("sorts oldest first", () => {
    const r = applyListQuery(items, { sort: "oldest", place: null, page: 1 });
    expect(r.items.map((e) => e.slug)).toEqual(["a", "b", "c"]);
  });
  it("filters by place", () => {
    const r = applyListQuery(items, { sort: "newest", place: "dublin", page: 1 });
    expect(r.items.map((e) => e.slug)).toEqual(["c", "a"]);
  });
  it("paginates and clamps the page number", () => {
    const many = Array.from({ length: PAGE_SIZE + 2 }, (_, i) =>
      item(`e${i}`, `2026-01-${String(i + 1).padStart(2, "0")}`, "dublin"),
    );
    const r = applyListQuery(many, { sort: "oldest", place: null, page: 99 });
    expect(r.totalPages).toBe(2);
    expect(r.page).toBe(2);
    expect(r.items.map((e) => e.slug)).toEqual([`e${PAGE_SIZE}`, `e${PAGE_SIZE + 1}`]);
  });
});

describe("past event content", () => {
  it("every event has text in all 20 public locales", () => {
    for (const e of PAST_EVENTS) {
      expect(Object.keys(e.text).sort()).toEqual([...PUBLIC_LOCALE_CODES].sort());
      for (const t of Object.values(e.text)) {
        expect(t.title && t.venue && t.summary && t.coverAlt).toBeTruthy();
      }
    }
  });
  it("slugs are unique and start with the event date", () => {
    expect(new Set(PAST_EVENTS.map((e) => e.slug)).size).toBe(PAST_EVENTS.length);
    for (const e of PAST_EVENTS) expect(e.slug.startsWith(e.date)).toBe(true);
  });
});

describe("past events from two sources (ADR-0002 §11)", () => {
  it("keeps the repository's custom page when both have the same path", () => {
    const repo = [{ ...item("2027-01-15-vigil", "2027-01-15", "dublin"), title: "custom" }];
    const db = [
      item("2027-01-15-vigil", "2027-01-15", "dublin"),
      item("2027-02-01-talk", "2027-02-01", "cork"),
    ];
    expect(mergePastEvents(repo, db).map((e) => [e.slug, e.title])).toEqual([
      ["2027-01-15-vigil", "custom"],
      ["2027-02-01-talk", "2027-02-01-talk"],
    ]);
  });
});
