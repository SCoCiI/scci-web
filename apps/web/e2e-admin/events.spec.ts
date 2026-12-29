import { expect, test, type Page } from "@playwright/test";
import { activatedVolunteer, script, signIn } from "./helpers";

// docs/prd/0005-upcoming-events.md §2, §4, §5; SPEC-0004 §8

const API = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 4200}`;
/** The public site is the same server on a host other than the back office. */
const PUBLIC = "http://localhost:3200";
/** Picks the 15th of next month, 14:00, in the date picker (always in the future). */
async function pickStart(page: Page) {
  await page.getByLabel("开始时间").click();
  await page.locator(".rdp-button_next").click();
  await page.locator(".rdp-day:not(.rdp-outside) button", { hasText: /^15$/ }).click();
  await page.getByRole("button", { name: "完成" }).click();
}

async function fillLanguage(page: Page, place: string, summary: string) {
  await page.getByLabel("地点", { exact: true }).fill(place);
  await page.getByLabel("简介").fill(summary);
}

test("a volunteer drafts and submits an event; a super admin publishes it", async ({ page, browser }) => {
  const id = Date.now().toString(36);
  await activatedVolunteer(page, "活动撰写者");

  await page.goto("/events");
  await page.getByRole("link", { name: "新建活动" }).click();
  await pickStart(page);
  await page.getByLabel("英文标题").fill(`Candlelight vigil ${id}`);
  await page.getByLabel("简体中文标题").fill(`烛光悼念 ${id}`);
  await page.getByRole("button", { name: "创建草稿" }).click();

  await expect(page.getByRole("heading", { name: `Candlelight vigil ${id}` })).toBeVisible();
  await expect(page.getByText("草稿", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "城市" }).click();
  await page.getByRole("option", { name: "都柏林", exact: true }).click();
  await fillLanguage(page, "GPO", "A vigil in the city centre.");

  // Body with formatting from the toolbar.
  const body = page.getByRole("textbox", { name: "正文（可选）" });
  await body.click();
  await page.getByRole("button", { name: "加粗" }).click();
  await page.keyboard.type("Bring a candle");

  await page.getByRole("tab", { name: /简体中文/ }).click();
  await fillLanguage(page, "邮政总局门前", "在市中心举行的悼念活动。");
  await page.getByRole("button", { name: "提交审核" }).click();
  await expect(page.getByText("待审核", { exact: true }).first()).toBeVisible();
  // Volunteers can no longer edit a submission.
  await expect(page.getByText("你只能查看这个活动")).toBeVisible();
  const eventUrl = page.url();

  // A super admin reviews and publishes.
  const adminPage = await (await browser.newContext()).newPage();
  const adminEmail = await activatedVolunteer(adminPage, "活动审核者");
  script("set-super-admin", "grant", adminEmail);
  await signIn(adminPage, adminEmail);
  await adminPage.goto(new URL(eventUrl).pathname);
  await adminPage.getByRole("button", { name: "发布" }).click();
  await expect(adminPage.getByText("已发布", { exact: true }).first()).toBeVisible();

  // The public API now lists it, with the bold text kept as Markdown.
  const res = await fetch(`${API}/api/public/events/upcoming`);
  const items = (await res.json()).items as {
    slug: string;
    translations: { en: { title: string; body: string } };
  }[];
  const published = items.find((e) => e.translations.en.title === `Candlelight vigil ${id}`);
  expect(published?.translations.en.body).toContain("**Bring a candle**");

  // The public site shows it right away: the API asked Next.js to refresh (SPEC-0004 §9.2).
  const publicPage = await (await browser.newContext()).newPage();
  await publicPage.goto(`${PUBLIC}/zh-hans/events/upcoming`);
  await expect(publicPage.getByRole("link", { name: new RegExp(`烛光悼念 ${id}`) })).toBeVisible();
  await publicPage.goto(`${PUBLIC}/en/events/upcoming/${published!.slug}`);
  await expect(publicPage.getByRole("heading", { name: `Candlelight vigil ${id}` })).toBeVisible();
  await expect(publicPage.locator("strong", { hasText: "Bring a candle" })).toBeVisible();
  await expect(publicPage.getByRole("link", { name: "Add to calendar" })).toBeVisible();

  // An event that has already ended goes straight to the past list, with a generated page
  // (statically generated route, rendered on first request: PRD-0005 §7, SPEC-0004 §9.4).
  const ended = await adminPage.request.post("/api/admin/events", {
    data: {
      startsAt: new Date(Date.now() - 3 * 864e5).toISOString(),
      city: "cork",
      translations: {
        en: { title: `Past talk ${id}`, place: "City Library", summary: "A talk that took place." },
        "zh-Hans": { title: `过往讲座 ${id}`, place: "市图书馆", summary: "已经举行的讲座。" },
      },
    },
    headers: { origin: new URL(adminPage.url()).origin },
  });
  expect(ended.status()).toBe(201);
  const endedEvent = (await ended.json()) as { id: string; slug: string; version: number };
  const publishedEnded = await adminPage.request.post(`/api/admin/events/${endedEvent.id}/publish`, {
    data: { version: endedEvent.version },
    headers: { origin: new URL(adminPage.url()).origin },
  });
  expect(publishedEnded.status()).toBe(200);
  await publicPage.goto(`${PUBLIC}/zh-hans/events/past`);
  await expect(publicPage.getByRole("link", { name: `过往讲座 ${id}` })).toBeVisible();
  await publicPage.goto(`${PUBLIC}/zh-hans/events/past/${endedEvent.slug}`);
  await expect(publicPage.getByRole("heading", { name: `过往讲座 ${id}` })).toBeVisible();
  // The old upcoming address forwards to the past page.
  await publicPage.goto(`${PUBLIC}/zh-hans/events/upcoming/${endedEvent.slug}`);
  await expect(publicPage).toHaveURL(new RegExp(`/zh-hans/events/past/${endedEvent.slug}$`));

  // The audit log shows the steps.
  await adminPage.goto("/audit-logs");
  await expect(adminPage.getByText("发布活动").first()).toBeVisible();
});

test("missing fields are marked when submitting an incomplete draft", async ({ page }) => {
  await activatedVolunteer(page, "活动撰写者");
  await page.goto("/events/new");
  await pickStart(page);
  await page.getByLabel("英文标题").fill(`Incomplete ${Date.now().toString(36)}`);
  await page.getByLabel("简体中文标题").fill("未填完");
  await page.getByRole("button", { name: "创建草稿" }).click();
  await page.getByRole("button", { name: "提交审核" }).click();
  await expect(page.getByText(/还有必填项没有填写/)).toBeVisible();
});
