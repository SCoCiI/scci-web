import { expect, test } from "@playwright/test";

// docs/prd/0001-site-shell.md

const isDesktop = (width: number) => width >= 1024; // Tailwind `lg`

test.describe("root redirect", () => {
  test.use({ locale: "zh-CN" });

  test("sends a Chinese browser to the Simplified Chinese home page", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/zh-hans$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  });
});

test("writes no cookies (ADR-0002 §6)", async ({ page, context }) => {
  await page.goto("/");
  await page.goto("/en/does-not-exist");
  expect(await context.cookies()).toEqual([]);
});

test("shows the localized 404 page with status 404", async ({ page }) => {
  const response = await page.goto("/zh-hant/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("找不到頁面");
  await page.getByRole("link", { name: "回到首頁" }).click();
  await expect(page).toHaveURL(/\/zh-hant$/);
});

test("language modal switches to the same page in another language", async ({ page }) => {
  await page.goto("/en/does-not-exist");
  await page.getByRole("button", { name: "Language" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a language" });
  await expect(dialog.getByRole("link")).toHaveCount(20);
  await dialog.getByRole("link", { name: "繁體中文" }).click();
  await expect(page).toHaveURL(/\/zh-hant\/does-not-exist$/);
});

test("navigation is reachable at every screen size", async ({ page, viewport }) => {
  await page.goto("/en");
  if (isDesktop(viewport!.width)) {
    await page.getByRole("button", { name: "About" }).click();
    await page.getByRole("menuitem", { name: "Founding Declaration" }).click();
  } else {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .getByRole("dialog", { name: "Menu" })
      .getByRole("link", { name: "Founding Declaration" })
      .click();
  }
  await expect(page).toHaveURL(/\/en\/declaration$/);
});

test("Urdu pages are laid out right-to-left", async ({ page }) => {
  await page.goto("/ur");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("footer shows the emergency notice", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("note")).toContainText("999 or 112");
});

test.describe("Founding Declaration (PRD-0002)", () => {
  test("shows the official Traditional Chinese text", async ({ page }) => {
    await page.goto("/zh-hant/declaration");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("共同宣言");
    await expect(page.getByRole("heading", { level: 2, name: "我們的原則" })).toBeVisible();
    await expect(page.getByRole("note")).toHaveCount(1); // only the footer notice, no fallback notice
    await expect(page.getByRole("link", { name: "下載 PDF" })).toHaveAttribute(
      "href",
      "/documents/scci-founding-declaration.pdf",
    );
  });

  test("unofficial translations are marked at the top and bottom", async ({ page }) => {
    await page.goto("/ja/declaration");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("設立宣言");
    const notices = page.getByTestId("unofficial-notice");
    await expect(notices).toHaveCount(2);
    await expect(notices.first()).toContainText("非公式翻訳");
    await expect(notices.first()).toContainText("英語版が優先");
    await notices.first().getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/declaration$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Founding Declaration");
    await expect(page.getByTestId("unofficial-notice")).toHaveCount(0);
  });
});

test.describe("Past events list (PRD-0003)", () => {
  test("lists the Dublin vigil with date, location and photo credit", async ({ page }) => {
    await page.goto("/zh-hans/events/past");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("过往活动");
    const card = page.getByRole("article").filter({ hasText: "悼念梁杰财（Jacky）集会" });
    await expect(card).toContainText("2026年12月12日");
    await expect(card).toContainText("都柏林 GPO");
    await expect(card.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by-sa/4.0/",
    );
  });

  test("sort and location filter are kept in the URL", async ({ page }) => {
    await page.goto("/en/events/past");
    await page.getByRole("combobox", { name: "Sort" }).click();
    await page.getByRole("option", { name: "Oldest first" }).click();
    await expect(page).toHaveURL(/\?sort=oldest$/);
    await page.getByRole("combobox", { name: "Location" }).click();
    await page.getByRole("option", { name: "Dublin" }).click();
    await expect(page).toHaveURL(/\?sort=oldest&place=dublin$/);
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Sort" })).toHaveText("Oldest first");
  });

  test("the card links to the event detail page", async ({ page }) => {
    await page.goto("/en/events/past");
    await page.getByRole("link", { name: "Vigil for Jie Cai ‘Jacky’ Liang" }).click();
    await expect(page).toHaveURL(/\/en\/events\/past\/2026-12-12-dublin-vigil$/);
  });
});

test.describe("Dublin vigil detail page (zh-Hans draft)", () => {
  const url = "/zh-hans/events/past/2026-12-12-dublin-vigil";

  test("shows the hero, link panels, epigraph, body and elegy", async ({ page }) => {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("悼念梁杰财（Jacky）集会");
    await expect(page.getByRole("link", { name: /Hundreds gather outside GPO/ })).toHaveAttribute(
      "href",
      /independent\.ie/,
    );
    await expect(page.getByText("民吾同胞，物吾与也")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "一个想回家的人" })).toBeVisible();
    await expect(page.getByRole("region", { name: "悼词" })).toContainText("魂兮归来");
  });

  test("font credit opens from the info button", async ({ page }) => {
    await page.goto(url);
    await page.getByRole("button", { name: "字体版权信息" }).click();
    await expect(page.getByRole("link", { name: "CC BY-ND 3.0 TW" })).toBeVisible();
  });

  test("gallery moves between photos", async ({ page }) => {
    await page.goto(url);
    const gallery = page.getByRole("region", { name: "照片集" });
    await expect(gallery).toContainText("1 / 7");
    await gallery.getByRole("button", { name: "下一张" }).click();
    await expect(gallery).toContainText("2 / 7");
  });

  test("locales without finished text are not generated yet", async ({ page }) => {
    const response = await page.goto("/en/events/past/2026-12-12-dublin-vigil");
    expect(response?.status()).toBe(404);
  });
});

test("the test-site banner is absent unless built for staging", async ({ page }) => {
  await page.goto("/zh-hans");
  await expect(page.getByText("测试网站：")).toHaveCount(0);
});
