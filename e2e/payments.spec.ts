import { expect, test } from "@playwright/test";
import { loginWithDevCode } from "./helpers";

/**
 * Needs the SANDBOX payment setup in .env.local (see .env.example) and demo data:
 *   PAYMENT_PROVIDER=test, PAYMENT_WEBHOOK_SECRET=..., PAYMENT_POLICY_JSON=...
 * Run with:  E2E_PAYMENTS=1 npm run test:e2e
 * No real money is involved: the "gateway" is a development page.
 */
test.skip(!process.env.E2E_PAYMENTS, "set E2E_PAYMENTS=1 (needs the sandbox payment configuration)");

const address = { recipient: "علی رضایی", phone: "09123456789", city: "مشهد", address: "خیابان امام رضا، پلاک ۱۰، واحد ۲", postalCode: "9187612345" };

async function fillAddress(page: import("@playwright/test").Page) {
  await page.getByLabel("نام تحویل‌گیرنده").fill(address.recipient);
  await page.getByLabel("شماره موبایل تحویل‌گیرنده").fill(address.phone);
  // Accessible name (role + name): the visible label is "شهر*" (required marker, aria-hidden), and an exact label-TEXT match
  // would never find it. "exact" is still needed so "شهر" does not also match other fields that merely contain the word.
  await page.getByRole("textbox", { name: "شهر", exact: true }).fill(address.city);
  await page.getByLabel("کد پستی (۱۰ رقم)").fill(address.postalCode);
  await page.getByLabel("آدرس کامل").fill(address.address);
}

test("group buy: checkout -> fake gateway -> paid order waiting for the group -> cancel with refund", async ({ page }) => {
  await page.goto("/group-buys?q=" + encodeURIComponent("هدفون"));
  await page.locator("article").first().getByRole("link").first().click();
  await page.getByRole("link", { name: "ورود برای ثبت علاقه‌مندی" }).click();
  await loginWithDevCode(page);

  await page.getByRole("link", { name: "پرداخت و پیوستن به خرید گروهی" }).click();
  await expect(page).toHaveURL(/\/checkout\/group-buy\//);
  // The rules come from the policy, and the sandbox notice is visible.
  await expect(page.getByText("اگر گروه تا پایان مهلت به حداقل تعداد نرسد، کل مبلغ بازگردانده می‌شود.")).toBeVisible();
  await expect(page.getByText("حالت آزمایشی")).toBeVisible();

  // Invalid address -> field errors, nothing is created.
  await page.getByRole("button", { name: "پرداخت", exact: true }).click();
  await expect(page.getByText("این فیلد الزامی است.").first()).toBeVisible();

  await fillAddress(page);
  await page.getByRole("button", { name: "پرداخت", exact: true }).click();

  // The fake gateway page (404 in production).
  await expect(page).toHaveURL(/\/dev\/pay\//);
  await page.getByRole("button", { name: "پرداخت موفق" }).click();

  await expect(page).toHaveURL(/\/account\/orders\//);
  await expect(page.getByText("پرداخت‌شده؛ منتظر پایان مهلت گروه").first()).toBeVisible();

  // Withdraw before the group closes (policy allows it): confirmation names the refund.
  await page.getByRole("button", { name: "لغو سفارش" }).click();
  await expect(page.getByText("مبلغ پرداخت‌شده به‌طور کامل بازگردانده می‌شود.")).toBeVisible();
  await page.getByRole("button", { name: "تأیید لغو سفارش" }).click();
  await page.reload();
  await expect(page.getByText(/بازپرداخت/).first()).toBeVisible();
});

test("failed payment keeps the order unpaid and payable again", async ({ page }) => {
  await page.goto("/group-buys?q=" + encodeURIComponent("کتری"));
  await page.locator("article").first().getByRole("link").first().click();
  await page.getByRole("link", { name: "ورود برای ثبت علاقه‌مندی" }).click();
  await loginWithDevCode(page);
  await page.getByRole("link", { name: "پرداخت و پیوستن به خرید گروهی" }).click();
  await fillAddress(page);
  await page.getByRole("button", { name: "پرداخت", exact: true }).click();
  await page.getByRole("button", { name: "پرداخت ناموفق" }).click();

  await expect(page).toHaveURL(/\/account\/orders\//);
  await expect(page.getByText("در انتظار پرداخت").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "پرداخت سفارش" })).toBeVisible();
});

test("an order belongs to its buyer only; the dev gateway rejects malformed references", async ({ page }) => {
  expect((await page.goto("/dev/pay/not-a-uuid"))?.status()).toBe(404);
  expect((await page.goto("/dev/pay/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
  expect((await page.goto("/account/orders/00000000-0000-4000-8000-000000000000"))?.url()).toContain("/login");
});

test("webhook endpoint refuses unsigned and forged requests", async ({ request }) => {
  const body = JSON.stringify({ eventId: "x", paymentId: "00000000-0000-4000-8000-000000000000", providerRef: "r", status: "succeeded", amountToman: 1, currency: "IRT" });
  expect((await request.post("/api/payments/webhook", { data: body })).status()).toBe(401);
  expect((await request.post("/api/payments/webhook", { data: body, headers: { "x-signature": "deadbeef" } })).status()).toBe(401);
});
