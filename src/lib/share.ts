/** Text for sharing a group buy. Pure and unit-tested. Works with any channel (messenger, SMS, copy). */
import { formatNumber, formatToman } from "./persian";

export interface ShareInput {
  title: string;
  /** how many more units are needed to reach the minimum (0 = already reached) */
  remaining: number;
  unitPriceToman: number;
  url: string;
}

/** The "[نمونه]" prefix of demo data must not be sent to real people as if it were a product name. */
export function cleanShareTitle(title: string): string {
  return title.replace(/^\[[^\]]{1,20}\]\s*/, "").trim();
}

export function buildShareText(input: ShareInput): string {
  const title = cleanShareTitle(input.title);
  const need =
    input.remaining > 0
      ? `هنوز ${formatNumber(input.remaining)} عدد دیگر تا تکمیل گروه لازم است؛ بپیوند تا قیمت بهتر بشود.`
      : "گروه تکمیل شده؛ هنوز می‌توانی بپیوندی.";
  return `«${title}» با قیمت ${formatToman(input.unitPriceToman)} در هم خرید.\n${need}\n${input.url}`;
}

/** Only absolute http(s) URLs may be shared (never javascript: or data:). */
export function isShareableUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function smsHref(text: string): string {
  return `sms:?&body=${encodeURIComponent(text)}`;
}
