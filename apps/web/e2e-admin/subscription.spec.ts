import { expect, test } from "@playwright/test";
import { activatedVolunteer, fromMail, script, signIn, uniqueEmail } from "./helpers";

// docs/prd/0007-email-subscription.md §2, SPEC-0006 §7

const PUBLIC = "http://localhost:3200";

test("a visitor subscribes and confirms; the form is hidden while the flag is off", async ({
  page,
  browser,
}) => {
  const adminEmail = await activatedVolunteer(page, "订阅管理员");
  script("set-super-admin", "grant", adminEmail);
  await signIn(page, adminEmail);
  const origin = new URL(page.url()).origin;
  const setFlag = (state: string) =>
    page.request.put("/api/admin/flags/subscription", { data: { state }, headers: { origin } });

  const visitor = await (await browser.newContext()).newPage();
  expect((await setFlag("off")).status()).toBe(200);
  expect((await visitor.goto(`${PUBLIC}/zh-hans/subscribe`))?.status()).toBe(404);

  expect((await setFlag("on")).status()).toBe(200);
  const email = uniqueEmail("subscriber");
  await expect(async () => {
    const res = await visitor.goto(`${PUBLIC}/zh-hans/subscribe`);
    expect(res?.status()).toBe(200);
  }).toPass({ timeout: 15_000 });
  await visitor.getByLabel("邮箱").fill(email);
  await expect(visitor.getByRole("combobox", { name: "邮件语言" })).toHaveText("简体中文");
  await visitor.getByRole("checkbox").check();
  const sentAt = Date.now();
  await visitor.getByRole("button", { name: "订阅" }).click();
  await expect(visitor.getByText(`我们已向 ${email} 发送了一封确认邮件`)).toBeVisible();

  const token = await fromMail(email, /confirm\?token=(\S+)/, sentAt);
  await visitor.goto(`${PUBLIC}/zh-hans/subscribe/confirm?token=${token}`);
  await visitor.getByRole("button", { name: "确认订阅" }).click();
  await expect(visitor.getByText("订阅成功，谢谢你！")).toBeVisible();
  await expect(visitor.getByText("如果你把我们的邮件标记为垃圾邮件")).toBeVisible();

  // The same link does not work twice.
  await visitor.goto(`${PUBLIC}/zh-hans/subscribe/confirm?token=${token}`);
  await visitor.getByRole("button", { name: "确认订阅" }).click();
  await expect(visitor.getByText("这个链接已过期或已经使用过。")).toBeVisible();

  await setFlag("off");
});
