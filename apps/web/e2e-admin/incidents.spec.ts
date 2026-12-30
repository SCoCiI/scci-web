import { expect, test, type Page } from "@playwright/test";
import { activatedVolunteer, script, signIn } from "./helpers";

// PRD-0009 §5, SPEC-0007 §9

async function choose(page: Page, label: string, option: string, nth = 0) {
  await page.getByRole("combobox", { name: label, exact: true }).nth(nth).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("a volunteer records an incident on a phone; an admin exports and deletes it", async ({
  page,
  browser,
}) => {
  const area = `Tullow ${Date.now().toString(36)}`;
  await page.setViewportSize({ width: 390, height: 844 });
  const volunteerEmail = await activatedVolunteer(page, "事件录入者");

  await page.goto("/incidents");
  // Volunteers record but cannot export.
  await expect(page.getByRole("button", { name: "导出" })).toHaveCount(0);
  await page.getByRole("link", { name: "新建记录" }).click();

  // Saving an empty form marks the required fields.
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("请检查标出的字段。")).toBeVisible();

  await page.getByLabel("发生日期").click();
  await page.locator(".rdp-day:not(.rdp-outside):not([data-disabled]) button").first().click();
  // Carlow has one constituency, chosen automatically.
  await page.getByRole("combobox", { name: "郡" }).click();
  await page.getByRole("textbox", { name: "搜索" }).fill("carl");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.getByRole("option", { name: "卡洛（Carlow）" }).click();
  await expect(page.getByRole("combobox", { name: "国会选区" })).toHaveText("Carlow-Kilkenny");
  await page.getByLabel("城镇 / 区域").fill(area);
  await choose(page, "场所类型", "街道");
  await page.getByRole("button", { name: "言语辱骂或骚扰" }).click();
  await choose(page, "种族歧视言行", "有");
  await choose(page, "受伤情况", "无需就医的皮外伤");
  await choose(page, "是否报警", "已报警");
  await choose(page, "年龄段", "18–25");
  await choose(page, "性别", "女");
  await page.getByRole("button", { name: "添加受害者" }).click();
  await choose(page, "年龄段", "年龄不详", 1);
  await choose(page, "性别", "性别不详", 1);
  await choose(page, "加害者人数", "1 人");
  await choose(page, "加害者年龄", "成年人");
  await choose(page, "信息来源", "当事人直接告知");
  await page.getByLabel("事件经过").fill("一名男子在街上对受害者大声辱骂。");
  await expect(page.getByText("请检查标出的字段。")).toHaveCount(0);
  await page.getByRole("button", { name: "保存" }).click();

  await expect(page.getByRole("heading", { name: "事件记录" })).toBeVisible();
  await expect(page.getByText("受害者 2：年龄不详 性别不详")).toBeVisible();

  // Edit.
  await page.getByRole("link", { name: "编辑" }).click();
  await choose(page, "受伤情况", "需要住院");
  await page.getByRole("button", { name: "保存" }).click();
  // Back on the detail page (the form also holds the option text in a hidden select).
  await expect(page.getByRole("heading", { name: "事件记录" })).toBeVisible();
  await expect(page.locator("dd", { hasText: "需要住院" })).toBeVisible();

  // The list filters by county.
  await page.goto("/incidents?county=carlow");
  await expect(page.getByText(area)).toBeVisible();
  await page.goto("/incidents?county=cork");
  await expect(page.getByText(area)).toHaveCount(0);

  // An admin exports the county and deletes the record.
  const adminPage = await browser.newPage();
  script("set-super-admin", "grant", volunteerEmail);
  await signIn(adminPage, volunteerEmail);
  await adminPage.goto("/incidents?county=carlow");
  await adminPage.getByRole("button", { name: "导出" }).click();
  const download = adminPage.waitForEvent("download");
  await adminPage.getByRole("button", { name: "确认" }).click();
  expect((await download).suggestedFilename()).toMatch(/^scci-incidents-\d{4}-\d{2}-\d{2}\.csv$/);

  await adminPage.getByText(area).click();
  await adminPage.getByRole("button", { name: "删除" }).click();
  await adminPage.getByRole("button", { name: "确认" }).click();
  await expect(adminPage.getByRole("heading", { name: "袭击事件" })).toBeVisible();
  await expect(adminPage.getByText(area)).toHaveCount(0);
});

test("an admin adds and deactivates incident types; the form follows", async ({ page: first, browser }) => {
  const id = Date.now().toString(36);
  const email = await activatedVolunteer(first, "分类管理员");
  script("set-super-admin", "grant", email);
  const page = await browser.newPage();
  await signIn(page, email);

  await page.goto("/incidents");
  await page.getByRole("link", { name: "管理分类" }).click();
  await expect(page.getByRole("heading", { name: "事件分类" })).toBeVisible();

  // Add a type in three languages.
  await page.getByRole("button", { name: "新增选项" }).click();
  await page.getByLabel("简体中文名称").fill(`跟踪尾随 ${id}`);
  await page.getByLabel("繁体中文名称").fill(`跟蹤尾隨 ${id}`);
  await page.getByLabel("英文名称").fill(`Stalking ${id}`);
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText(`跟踪尾随 ${id}`)).toBeVisible();

  // Add another and deactivate it.
  await page.getByRole("button", { name: "新增选项" }).click();
  await page.getByLabel("简体中文名称").fill(`临时 ${id}`);
  await page.getByLabel("繁体中文名称").fill(`臨時 ${id}`);
  await page.getByLabel("英文名称").fill(`Temporary ${id}`);
  await page.getByRole("button", { name: "保存" }).click();
  await page.getByRole("button", { name: `「临时 ${id}」的操作` }).click();
  await page.getByRole("menuitem", { name: "停用" }).click();
  await page.getByRole("button", { name: "确认" }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: `临时 ${id}` })
      .getByText("已停用"),
  ).toBeVisible();

  // "Other" is protected: no deactivate, merge or delete.
  await page.getByRole("button", { name: "「其他」的操作" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["改名"]);
  await page.keyboard.press("Escape");

  // The form offers the new type, not the inactive one.
  await page.goto("/incidents/new");
  await expect(page.getByRole("button", { name: `跟踪尾随 ${id}` })).toBeVisible();
  await expect(page.getByRole("button", { name: `临时 ${id}` })).toHaveCount(0);

  // Unused options can be deleted.
  await page.goto("/incidents/categories");
  await page.getByRole("button", { name: `「临时 ${id}」的操作` }).click();
  await page.getByRole("menuitem", { name: "删除" }).click();
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByText(`临时 ${id}`)).toHaveCount(0);
});
