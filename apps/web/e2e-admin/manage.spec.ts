import { expect, test } from "@playwright/test";
import { activatedVolunteer, script, signIn, uniqueEmail } from "./helpers";

// docs/prd/0004-auth-and-accounts.md §9–§11

test("volunteers see neither user management nor the audit log", async ({ page }) => {
  await activatedVolunteer(page);
  const menu = page.getByRole("navigation", { name: "菜单" }).first();
  await page.getByRole("banner").getByRole("button").last().click();
  await expect(page.getByRole("menuitem", { name: "用户设置" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu.getByRole("link", { name: "用户管理" })).toHaveCount(0);
  await page.goto("/users");
  await expect(page.getByRole("heading", { name: "没有权限" })).toBeVisible();
  await page.goto("/audit-logs");
  await expect(page.getByRole("heading", { name: "没有权限" })).toBeVisible();
});

test("a super admin invites, withdraws and sees it in the audit log", async ({ page }) => {
  const email = await activatedVolunteer(page, "超级管理员测试");
  script("set-super-admin", "grant", email); // signs the account out
  await signIn(page, email);

  await page.goto("/users");
  await page.getByRole("button", { name: "邀请志愿者" }).click();
  const invitee = uniqueEmail("invitee");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("邮箱").fill(invitee);
  await dialog.getByLabel("用户名").fill("新志愿者");
  await dialog.getByRole("button", { name: "发送邀请" }).click();
  await expect(page.getByText(`邀请已发送至 ${invitee}。`)).toBeVisible();

  const row = page.getByRole("listitem").filter({ hasText: invitee });
  await expect(row.getByText("待激活")).toBeVisible();
  await row.getByRole("button", { name: "操作" }).click();
  await page.getByRole("menuitem", { name: "撤回邀请" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "确认" }).click();
  await expect(row.getByText("已停用")).toBeVisible();

  await page.goto("/audit-logs");
  await expect(page.getByText("撤回邀请").first()).toBeVisible();
  await expect(page.getByText("新志愿者").first()).toBeVisible();
});

test("settings: change username and language", async ({ page }) => {
  await activatedVolunteer(page, "改名前");
  await page.goto("/settings");
  await page.getByLabel("用户名").fill("改名后");
  await page.getByRole("combobox", { name: "界面语言" }).click();
  await page.getByRole("option", { name: "English" }).click();
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByText("This device")).toBeVisible();
});
