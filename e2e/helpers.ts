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
  await page.getByLabel("شماره موبایل").fill(phone);
  await page.getByRole("button", { name: "دریافت کد تأیید" }).click();
  const box = page.getByRole("note").filter({ hasText: "فقط محیط توسعه" });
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
