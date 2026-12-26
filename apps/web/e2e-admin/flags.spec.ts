import { expect, test } from "@playwright/test";
import { activatedVolunteer, script, signIn } from "./helpers";

// docs/prd/0006-feature-flags.md §4–§5, SPEC-0005 §7

test("volunteers cannot open the feature flags page", async ({ page }) => {
  await activatedVolunteer(page, "开关志愿者");
  await page.goto("/flags");
  await expect(page.getByRole("heading", { name: "没有权限" })).toBeVisible();
});

test("a super admin switches a flag and creates a preview link", async ({ page }) => {
  const email = await activatedVolunteer(page, "开关管理员");
  script("set-super-admin", "grant", email);
  await signIn(page, email);
  // Start from "off" whatever an earlier test left behind.
  await page.request.put("/api/admin/flags/subscription", {
    data: { state: "off" },
    headers: { origin: new URL(page.url()).origin },
  });
  await page.goto("/flags");

  const group = page.getByRole("radiogroup", { name: "邮件订阅" });
  await group.getByRole("radio", { name: "有限开启" }).click();
  await expect(page.getByText("「邮件订阅」已设为有限开启")).toBeVisible();
  await expect(group.getByRole("radio", { name: "有限开启" })).toHaveAttribute("aria-checked", "true");

  // Going public asks first.
  await group.getByRole("radio", { name: "开启", exact: true }).click();
  await expect(page.getByText("开启后，所有访客都将看到这个功能")).toBeVisible();
  await page.getByRole("button", { name: "取消" }).click();
  await expect(group.getByRole("radio", { name: "有限开启" })).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "生成预览链接" }).click();
  await expect(page.getByLabel("预览链接")).toHaveValue(/\/preview\?token=/);

  // Leave the flag off for the other tests.
  await group.getByRole("radio", { name: "关闭" }).click();
  await expect(page.getByText("「邮件订阅」已设为关闭")).toBeVisible();

  await page.goto("/audit-logs");
  await expect(page.getByText("切换功能开关").first()).toBeVisible();
});

test("preview mode: testers see limited features until previews are revoked", async ({ page, browser }) => {
  const PUBLIC = "http://localhost:3200";
  const email = await activatedVolunteer(page, "预览管理员");
  script("set-super-admin", "grant", email);
  await signIn(page, email);
  // Start from "off" whatever an earlier test left behind.
  await page.request.put("/api/admin/flags/subscription", {
    data: { state: "off" },
    headers: { origin: new URL(page.url()).origin },
  });
  await page.goto("/flags");
  const group = page.getByRole("radiogroup", { name: "邮件订阅" });
  await group.getByRole("radio", { name: "有限开启" }).click();
  await expect(page.getByText("「邮件订阅」已设为有限开启")).toBeVisible();
  await page.getByRole("button", { name: "生成预览链接" }).click();
  const link = await page.getByLabel("预览链接").inputValue();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`${PUBLIC}/zh-hans`);
  await expect(visitor.locator('a[href$="/subscribe"]')).toHaveCount(0);

  const tester = await (await browser.newContext()).newPage();
  await tester.goto(link);
  await expect(tester.getByText("预览模式：你可以看到尚未公开的功能。")).toBeVisible();
  await tester.goto(`${PUBLIC}/zh-hans/events/past`);
  await expect(tester.locator('a[href$="/subscribe"]').first()).toBeAttached();

  // Revoking ends every preview at once.
  await page.getByRole("button", { name: "让所有预览失效" }).click();
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByText("所有预览已失效")).toBeVisible();
  await tester.reload();
  await expect(tester.locator('a[href$="/subscribe"]')).toHaveCount(0);
  await tester.goto(link);
  await expect(tester.getByRole("heading", { name: "预览链接已失效" })).toBeVisible();

  // On: everyone sees it. Then back to off for the other tests.
  await group.getByRole("radio", { name: "开启", exact: true }).click();
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByText("「邮件订阅」已设为开启")).toBeVisible();
  // Static pages are regenerated after the change; allow the first visit to do that.
  await expect(async () => {
    await visitor.reload();
    await expect(visitor.locator('a[href$="/subscribe"]').first()).toBeAttached({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await group.getByRole("radio", { name: "关闭" }).click();
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByText("「邮件订阅」已设为关闭")).toBeVisible();
});
