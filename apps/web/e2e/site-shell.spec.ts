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
