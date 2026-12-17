import { expect, test } from "@playwright/test";

const pages = ["/", "/group-buys", "/login", "/help"];

for (const path of pages) {
  test.describe(`layout ${path}`, () => {
    test("is RTL Persian with one main landmark", async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator("html")).toHaveAttribute("lang", "fa");
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
    });

    test("never scrolls sideways", async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("skip link is the first tab stop", async ({ page }) => {
      await page.goto(path);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "پرش به محتوای اصلی" })).toBeFocused();
    });
  });
}

test("mobile menu opens and closes with Escape", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "باز کردن منو" });
  await toggle.click();
  await expect(page.getByRole("navigation", { name: "ناوبری اصلی" }).last()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "باز کردن منو" })).toBeVisible();
});
