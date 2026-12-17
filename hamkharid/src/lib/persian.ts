/**
 * Persian text, number and date helpers.
 *
 * Rules used across the whole app:
 *  - User input is normalized with `normalizeDigits` BEFORE validation.
 *  - Money is an integer number of toman. Never a float.
 *  - Dates are stored in UTC; Jalali is for display only.
 */

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Convert Persian (۰-۹) and Arabic-Indic (٠-٩) digits to Latin (0-9). */
export function normalizeDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (ch) => {
    const persian = PERSIAN_DIGITS.indexOf(ch);
    if (persian !== -1) return String(persian);
    return String(ARABIC_INDIC_DIGITS.indexOf(ch));
  });
}

/** Convert Latin digits to Persian digits for display. */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS.charAt(Number(d)));
}

const numberFormatter = new Intl.NumberFormat("fa-IR");

/** 1650000 -> ۱٬۶۵۰٬۰۰۰ */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/**
 * Format an integer toman amount. Throws on floats/NaN so that money bugs
 * are caught early instead of being displayed.
 */
export function formatToman(amount: number): string {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError("Money must be a safe integer amount of toman.");
  }
  return `${formatNumber(amount)} تومان`;
}

/**
 * Parse a user-typed whole number such as "۱٬۶۵۰٬۰۰۰", "1,650,000", "1.650.000" or "۱۰".
 * Separators (comma, Persian/Arabic comma, dot) are accepted ONLY as proper thousands
 * grouping (groups of exactly three digits). So "1.5", "1,5" or "12,34" are rejected
 * instead of silently turning into 15 or 1234.
 * Returns null when the text is not a non-negative whole number.
 */
export function parseWholeNumber(input: string): number | null {
  const cleaned = normalizeDigits(input).replace(/\s/g, "");
  let digits: string;
  if (/^\d+$/.test(cleaned)) digits = cleaned;
  else if (/^\d{1,3}([,٬،.]\d{3})+$/.test(cleaned)) digits = cleaned.replace(/[,٬،.]/g, "");
  else return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Normalize text for SEARCH matching only (never store the result in place of
 * the original text): unify Arabic/Persian letters, digits, remove ZWNJ,
 * tatweel and diacritics, lowercase Latin, collapse spaces.
 */
export function normalizeSearchText(input: string): string {
  return normalizeDigits(input)
    .replace(/ي/g, "ی")
    .replace(/ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ/g, "ه")
    .replace(/[\u200c\u200d\u0640]/g, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const jalaliDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "Asia/Tehran",
});

/** Display a UTC date as a Jalali date (Tehran time), e.g. ۱ فروردین ۱۴۰۵ */
export function formatJalaliDate(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) throw new RangeError("Invalid date");
  return jalaliDateFormatter.format(d);
}

/** Human readable remaining time: "۲ روز و ۵ ساعت", "۳ ساعت", "۴۰ دقیقه". */
export function formatRemaining(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "پایان‌یافته";
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0
      ? `${toPersianDigits(days)} روز و ${toPersianDigits(hours)} ساعت`
      : `${toPersianDigits(days)} روز`;
  }
  if (hours > 0) return `${toPersianDigits(hours)} ساعت`;
  return `${toPersianDigits(Math.max(minutes, 1))} دقیقه`;
}

/** Whole-number progress percentage clamped to 0..100. */
export function toPercent(current: number, target: number): number {
  if (!(target > 0) || !Number.isFinite(current)) return 0;
  return Math.min(100, Math.max(0, Math.round((current / target) * 100)));
}
