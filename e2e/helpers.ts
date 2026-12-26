import type { Page } from "@playwright/test";

const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

export function toLatinDigits(text: string): string {
  return text.replace(/[۰-۹]/g, (d) => String(PERSIAN.indexOf(d)));
}

/** A fresh Iranian mobile number, so the 60 s resend cooldown never collides between runs. */
export function randomMobile(): string {
  let digits = "";
  for (let i = 0; i < 9; i++) digits += Math.floor(Math.random() * 10);
  return `09${digits}`;
}

/** Logs in through the real UI using the development code box (needs ENABLE_MOCK_SMS=true). */
export async function loginWithDevCode(page: Page, phone = randomMobile()) {
  // New accounts must register first; a number that already has a password logs in instead.
  const next = new URL(page.url()).searchParams.get("next") ?? "/account";
  const password = "e2e-test-password";
  const submit = async () => {
    await page.getByLabel("شماره موبایل").fill(phone);
    await page.locator('input[autocomplete$="-password"]').fill(password);
    await page.getByRole("button", { name: "دریافت کد تأیید" }).click();
  };

  await page.goto(`/register?next=${encodeURIComponent(next)}`);
  await page.locator('input[name="name"]').fill("کاربر آزمایشی");
  await page.locator('select[name="city"]').selectOption({ index: 1 });
  await submit();

  const note = page.getByRole("note").filter({ hasText: "فقط محیط توسعه" });
  const taken = page.getByText("قبلاً ثبت‌نام کرده است");
  await note.or(taken).first().waitFor();
  if (await taken.isVisible()) {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await submit();
  }
  const box = note;
  await box.waitFor();
  const code = toLatinDigits((await box.innerText()).replace(/\D+/g, (m) => (/[۰-۹]/.test(m) ? m : " ")))
    .split(" ")
    .find((part) => /^\d{6}$/.test(part));
  if (!code) throw new Error("Dev code not found. Is ENABLE_MOCK_SMS=true?");
  // By accessible name (role + name), not raw label text: the visible label is "کد تأیید*" (required marker),
  // but its accessible name, which is what assistive technology reads, is exactly "کد تأیید".
  await page.getByRole("textbox", { name: "کد تأیید", exact: true }).fill(code);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}
