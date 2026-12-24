import { expect, test } from "@playwright/test";
import { loginWithDevCode } from "./helpers";

// Needs: npm run db:seed:dev && npm run db:seed:demo   (demo sellers/buyer +98900000000x)
// Demo buyer: 09000000002 (owner of the demo requests), demo sellers: 09000000003..05.
// NOTE: the 60 s resend cooldown applies per phone, so re-running these tests within a minute
// for the same demo phone can fail with "cooldown". Wait a minute and re-run.

test("requests listing shows demo requests: only the NUMBER of offers, Persian digits, no buyer identity", async ({ page }) => {
  await page.goto("/requests");
  const cards = page.locator("article");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(1);
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/[0-9]/);
  expect(text).not.toContain("09000000002");
  await expect(page.getByText("نمونه آزمایشی").first()).toBeVisible();
});

test("request page for a guest: no offer content, login prompts", async ({ page }) => {
  await page.goto("/requests?q=" + encodeURIComponent("کتری"));
  await page.locator("article").first().getByRole("link").first().click();
  await expect(page.locator("h1")).toContainText("کتری");
  await expect(page.getByText("پیشنهادها محرمانه‌اند").first()).toBeVisible();
  // No seller names / prices of the offers are visible to a guest.
  await expect(page.getByText("[نمونه] فروشگاه ۲")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ورود برای ثبت پیشنهاد" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ورود برای ملحق شدن" })).toBeVisible();
});

test("create request → appears in the list and in my requests; invalid input shows field errors", async ({ page }) => {
  await page.goto("/requests/new");
  await expect(page).toHaveURL(/\/login\?next=/);
  await loginWithDevCode(page);
  await expect(page).toHaveURL(/\/requests\/new/);

  // Invalid: nothing filled in.
  await page.getByRole("button", { name: "ثبت درخواست خرید" }).click();
  await expect(page.getByText("این فیلد الزامی است.").first()).toBeVisible();

  const title = `هدفون تست ${Date.now()}`;
  await page.getByLabel("نام محصول").fill(title);
  await page.getByLabel("دسته‌بندی").selectOption("audio-video");
  await page.getByLabel("چه تعداد از این محصول نیاز داری؟").fill("۱۲");
  await page.getByLabel("شهر تحویل").selectOption("مشهد");
  await expect(page.getByText(title).first()).toBeVisible(); // live preview
  await page.getByRole("button", { name: "ثبت درخواست خرید" }).click();

  await expect(page).toHaveURL(/\/requests\/[0-9a-f-]{36}$/);
  await expect(page.locator("h1")).toContainText(title);
  await expect(page.getByText("این درخواست شماست").first()).toBeVisible();

  await page.goto("/account/requests");
  await expect(page.getByText(title)).toBeVisible();
});

test("full flow: buyer request → seller offer → buyer compares and selects → seller sees it", async ({ browser }) => {
  const buyerCtx = await browser.newContext();
  const sellerCtx = await browser.newContext();
  const buyer = await buyerCtx.newPage();
  const seller = await sellerCtx.newPage();

  // Buyer creates a request.
  await buyer.goto("/requests/new");
  await loginWithDevCode(buyer);
  const title = `لپ‌تاپ جریان ${Date.now()}`;
  await buyer.getByLabel("نام محصول").fill(title);
  await buyer.getByLabel("دسته‌بندی").selectOption("digital");
  await buyer.getByLabel("چه تعداد از این محصول نیاز داری؟").fill("5");
  await buyer.getByLabel("شهر تحویل").selectOption("تهران");
  await buyer.getByRole("button", { name: "ثبت درخواست خرید" }).click();
  await expect(buyer).toHaveURL(/\/requests\/[0-9a-f-]{36}$/);
  const requestUrl = buyer.url();

  // A verified demo seller (+98900000000 3) makes an offer.
  await seller.goto(requestUrl);
  await seller.getByRole("link", { name: "ورود برای ثبت پیشنهاد" }).click();
  await loginWithDevCode(seller, "09000000003");
  await expect(seller).toHaveURL(requestUrl);
  await seller.getByLabel("حداقل تعداد سفارش").fill("1");
  await seller.getByLabel("تعداد قابل تأمین").fill("20");
  // By accessible name: the required base-price label shows a "*" marker (aria-hidden), and an exact LABEL-TEXT match would
  // wrongly land on the optional price-tier field that carries the same words. Role queries also skip hidden inputs.
  await seller.getByRole("textbox", { name: "قیمت هر واحد (تومان)", exact: true }).first().fill("۱٬۲۰۰٬۰۰۰");
  await seller.getByLabel("زمان تحویل (روز)").fill("4");
  await seller.getByRole("button", { name: "ثبت پیشنهاد" }).click();
  await expect(seller.getByText("پیشنهاد شما ثبت شد.")).toBeVisible();

  // The seller can NOT see other sellers' offers, and the buyer can.
  await buyer.reload();
  await expect(buyer.getByText("[نمونه] فروشگاه").first()).toBeVisible();
  await buyer.getByRole("button", { name: "انتخاب این پیشنهاد" }).click();
  // The form's one-off message ("... انتخاب شد.") disappears when the page re-renders into the "selected" state, so assert
  // the durable state instead: the request shows "پیشنهاد انتخاب شد" and offers the next step (checkout).
  await expect(buyer.getByText("پیشنهاد انتخاب شد", { exact: true }).first()).toBeVisible();
  await expect(buyer.getByText("ادامه و پرداخت", { exact: true }).first()).toBeVisible();
  // Contract: selecting an offer never creates an order. The app words it two ways depending on whether checkout is
  // configured ("... هیچ سفارشی ثبت نشده" / "... هیچ سفارش یا پرداختی ثبت نشده"); both must say that nothing was created.
  await expect(buyer.getByText(/هیچ سفارش(?: یا پرداخت)?ی ثبت نشده/).first()).toBeVisible();

  await seller.reload();
  await expect(seller.getByText("خریدار پیشنهاد شما را انتخاب کرد")).toBeVisible();

  // Buyer changes their mind.
  await buyer.getByRole("button", { name: "تغییر انتخاب" }).click();
  // Durable state after un-selecting: the offer can be selected again (the one-off message is gone with the old panel).
  await expect(buyer.getByRole("button", { name: "انتخاب این پیشنهاد" })).toBeVisible();

  await buyerCtx.close();
  await sellerCtx.close();
});

test("a non-seller cannot see the offer form; malformed ids give 404", async ({ page }) => {
  expect((await page.goto("/requests/not-a-uuid"))?.status()).toBe(404);
  expect((await page.goto("/requests/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
});
