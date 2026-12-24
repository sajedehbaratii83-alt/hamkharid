import { expect, test } from "@playwright/test";
import { loginWithDevCode } from "./helpers";

// Needs demo data: npm run db:seed:dev && npm run db:seed:demo

test("listing shows demo cards with Persian digits only", async ({ page }) => {
  await page.goto("/group-buys");
  const cards = page.locator("article");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(2);
  await expect(page.getByText("نمونه آزمایشی").first()).toBeVisible();

  const mainText = await page.locator("main").innerText();
  expect(mainText).not.toMatch(/[0-9]/);
});

test("search narrows results and shows an empty state when nothing matches", async ({ page }) => {
  await page.goto("/group-buys");
  const total = await page.locator("article").count();

  await page.goto("/group-buys?q=" + encodeURIComponent("کتری"));
  const filtered = await page.locator("article").count();
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(total);

  await page.goto("/group-buys?q=" + encodeURIComponent("چیزی-که-وجود-ندارد-xyz"));
  await expect(page.getByText("خرید گروهی فعالی پیدا نشد")).toBeVisible();
});

test("detail page shows progress, tiers and clearly separates interest from confirmed", async ({ page }) => {
  await page.goto("/group-buys?q=" + encodeURIComponent("کتری"));
  await page.locator("article").first().getByRole("link").first().click();

  await expect(page.locator("h1")).toContainText("کتری");
  await expect(page.getByRole("progressbar").first()).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText("علاقه‌مندی‌ها هنوز سفارش نیستند")).toBeVisible();
  await expect(page.getByText("در این مرحله پرداخت انجام نمی‌شود")).toBeVisible();
  expect(await page.locator("main").innerText()).not.toMatch(/[0-9]/);
});

test("registering interest requires login, then saves and can be withdrawn", async ({ page }) => {
  await page.goto("/group-buys?q=" + encodeURIComponent("کتری"));
  await page.locator("article").first().getByRole("link").first().click();
  // Client-side navigation is asynchronous: wait until we are really on the detail page BEFORE remembering its URL
  // (reading page.url() right after click() can still return the list URL).
  await page.waitForURL(/\/group-buys\/[0-9a-f-]{36}$/);
  const detailUrl = page.url();

  // Logged out: the CTA leads to login and back to this page.
  await page.getByRole("link", { name: "ورود برای ثبت علاقه‌مندی" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);

  await loginWithDevCode(page);
  await expect(page).toHaveURL(detailUrl);

  await page.getByRole("button", { name: "ثبت علاقه‌مندی" }).click();
  await expect(page.getByText("علاقه‌مندی شما ثبت شد.")).toBeVisible();
  await expect(page.getByText("علاقه‌مندی شما ثبت شده است")).toBeVisible();

  await page.getByRole("button", { name: "انصراف از علاقه‌مندی" }).click();
  await expect(page.getByText("علاقه‌مندی شما ثبت شده است")).toBeHidden();
});

test("unknown or malformed ids give a 404", async ({ page }) => {
  expect((await page.goto("/group-buys/not-a-uuid"))?.status()).toBe(404);
  expect((await page.goto("/group-buys/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
  expect((await page.goto("/stores/Bad_Slug!"))?.status()).toBe(404);
});

test("storefront lists the seller's active group buys", async ({ page }) => {
  await page.goto("/stores/demo-store");
  await expect(page.locator("h1")).toContainText("فروشگاه");
  await expect(page.locator("article").first()).toBeVisible();
});
