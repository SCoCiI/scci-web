import { expect, test } from "@playwright/test";
import { fromMail, inviteVolunteer, PASSWORD, uniqueEmail } from "./helpers";

// docs/prd/0004-auth-and-accounts.md

test("signed-out visitors are sent to the sign-in page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "登录" })).toBeVisible();
});

test("the back office is not reachable on the public host, and public pages are not on the admin host", async ({
  request,
}) => {
  expect((await request.get("http://localhost:3200/admin/login")).status()).toBe(404);
  expect((await request.get("http://localhost:3200/admin")).status()).toBe(404);
  expect((await request.get("/en")).status()).toBe(404);
  expect((await request.get("/admin/login")).status()).toBe(404);
});

test("back-office pages are not indexed", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("the sign-in page follows ?lang=", async ({ page }) => {
  await page.goto("/login?lang=en");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.goto("/login?lang=zh-Hant");
  await expect(page.getByRole("heading", { name: "登入" })).toBeVisible();
});

test("invite → activate → code → dashboard → sign out → sign in again", async ({ page }) => {
  const email = uniqueEmail("e2e");
  inviteVolunteer(email);
  const token = await fromMail(email, /token=(\S+)/);

  await page.goto(`/activate?token=${token}`);
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("新密码").fill(PASSWORD);
  await page.getByLabel("再次输入密码").fill(PASSWORD);
  const activatedAt = Date.now();
  await page.getByRole("button", { name: "激活" }).click();

  // Straight to the code step: no second password prompt.
  await expect(page.getByRole("heading", { name: "请查收邮件" })).toBeVisible();
  await page.getByLabel("验证码").fill(await fromMail(email, /验证码是：(\d{6})/, activatedAt));
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("heading", { name: "仪表盘" })).toBeVisible();
  await expect(page.getByText("你的角色：志愿者")).toBeVisible();

  await page.getByRole("banner").getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  const signedInAt = Date.now();
  await page.getByRole("button", { name: "继续" }).click();
  await page.getByLabel("验证码").fill(await fromMail(email, /验证码是：(\d{6})/, signedInAt));
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("heading", { name: "仪表盘" })).toBeVisible();
});

test("a wrong password shows a message that does not reveal whether the account exists", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("邮箱").fill(uniqueEmail("nobody"));
  await page.getByLabel("密码", { exact: true }).fill("not the right password");
  await page.getByRole("button", { name: "继续" }).click();
  // Scoped to the form: Next.js also renders a route announcer with role="alert".
  await expect(page.locator("form").getByRole("alert")).toHaveText("邮箱或密码错误。");
});

test("an invalid invitation link explains what to do", async ({ page }) => {
  await page.goto("/activate?token=not-a-real-token-at-all-000000");
  await expect(page.getByText("邀请链接无效或已过期")).toBeVisible();
});
