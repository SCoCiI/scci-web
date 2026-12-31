import { expect, test } from "@playwright/test";

// docs/prd/0008-contact.md, SPEC-0010 §6

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("lists the three channels; the email copies, the QR codes open in a dialog", async ({ page }) => {
  await page.goto("/zh-hans/contact");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("联系我们");
  await expect(page.getByText("我们可以用中文或英文回复")).toBeVisible();

  const email = page.getByRole("link", { name: "chinesesafetyie@zohomail.eu" });
  await expect(email).toHaveAttribute("href", "mailto:chinesesafetyie@zohomail.eu");
  const instagram = page.getByRole("link", { name: "@safetycommitteeofchineseie" });
  await expect(instagram).toHaveAttribute("href", "https://www.instagram.com/safetycommitteeofchineseie");
  await expect(instagram).toHaveAttribute("target", "_blank");
  const whatsapp = page.getByRole("link", { name: "加入 WhatsApp 社群" });
  await expect(whatsapp).toHaveAttribute("href", /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/);
  await expect(whatsapp).toHaveAttribute("target", "_blank");

  // Copy: the clipboard holds the address and the page says so.
  await page.getByRole("button", { name: "复制" }).click();
  await expect(page.getByText("复制成功")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("chinesesafetyie@zohomail.eu");

  // QR code: a dialog with the code and the link; Escape closes it and focus goes back.
  const trigger = page
    .getByRole("listitem")
    .filter({ hasText: "WhatsApp" })
    .getByRole("button", { name: "二维码" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "WhatsApp 社群" });
  await expect(dialog.getByRole("img", { name: "WhatsApp 社群 的二维码" }).locator("svg")).toBeVisible();
  await expect(dialog.getByText(/^https:\/\/chat\.whatsapp\.com\//)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("the footer has no contact column, only the contact page link", async ({ page }) => {
  await page.goto("/zh-hans");
  const footer = page.locator("footer");
  await expect(footer.getByText("chinesesafetyie@zohomail.eu")).toHaveCount(0);
  await expect(footer.getByRole("link", { name: "联系我们" })).toHaveAttribute("href", "/zh-hans/contact");
});
