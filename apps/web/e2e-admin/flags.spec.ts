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
