import { expect, test } from "@playwright/test";
import { activatedVolunteer, fromMail, script, signIn, uniqueEmail } from "./helpers";

// docs/prd/0007-email-subscription.md §3–§4, SPEC-0006 §9

const PUBLIC = "http://localhost:3200";

test("an admin sends a push; the subscriber receives it and unsubscribes from it", async ({
  page,
  browser,
}) => {
  const adminEmail = await activatedVolunteer(page, "推送管理员");
  script("set-super-admin", "grant", adminEmail);
  await signIn(page, adminEmail);
  const origin = new URL(page.url()).origin;
  await page.request.put("/api/admin/flags/subscription", { data: { state: "on" }, headers: { origin } });

  // A visitor subscribes in English.
  const reader = await (await browser.newContext()).newPage();
  const email = uniqueEmail("reader");
  await expect(async () => {
    expect((await reader.goto(`${PUBLIC}/en/subscribe`))?.status()).toBe(200);
  }).toPass({ timeout: 15_000 });
  await reader.getByLabel("Email address").fill(email);
  await reader.getByRole("checkbox").check();
  const subscribedAt = Date.now();
  await reader.getByRole("button", { name: "Subscribe" }).click();
  const token = await fromMail(email, /confirm\?token=(\S+)/, subscribedAt);
  await reader.goto(`${PUBLIC}/en/subscribe/confirm?token=${token}`);
  await reader.getByRole("button", { name: "Confirm subscription" }).click();
  await expect(reader.getByText("You are subscribed. Thank you!")).toBeVisible();

  // The admin writes both languages and sends.
  const id = Date.now().toString(36);
  await page.goto("/pushes");
  await page.getByRole("button", { name: "新建推送" }).click();
  await page.getByLabel("邮件标题").fill(`活动通知 ${id}`);
  await page.getByRole("textbox", { name: "正文" }).click();
  await page.keyboard.type("中文正文");
  await page.getByRole("tab", { name: /English/ }).click();
  await page.getByLabel("邮件标题").fill(`Event notice ${id}`);
  await page.getByRole("textbox", { name: "正文" }).click();
  await page.keyboard.type("English body");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("已保存").first()).toBeVisible();
  const sentAt = Date.now();
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.getByText(/将发送给 \d+ 位订阅者/)).toBeVisible();
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByText("已开始发送")).toBeVisible();

  // The English version arrives, with a way out.
  const unsubscribe = await fromMail(email, /Unsubscribe: (\S+)/, sentAt);
  await reader.goto(unsubscribe.replace(/^https?:\/\/[^/]+/, PUBLIC));
  await reader.getByRole("button", { name: "Unsubscribe" }).click();
  await expect(reader.getByText("You have been unsubscribed")).toBeVisible();

  await expect(async () => {
    await page.reload();
    await expect(page.getByText("已发送", { exact: true }).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await page.request.put("/api/admin/flags/subscription", { data: { state: "off" }, headers: { origin } });
});
