import { normalizeDigits, toPersianDigits } from "./persian";

/**
 * Normalize an Iranian mobile number to E.164 (+989XXXXXXXXX).
 * Accepts Persian/Arabic/Latin digits and the usual formats:
 * 09123456789, 9123456789, +989123456789, 00989123456789, "0912 345 6789".
 * Returns null when the input is not a valid Iranian mobile number.
 */
export function normalizeIranMobile(input: string): string | null {
  let s = normalizeDigits(input).replace(/[\s\-()\u200c\u200e\u200f\u202a-\u202e]/g, "");
  if (s.startsWith("+")) s = s.slice(1);

  if (s.startsWith("0098")) s = s.slice(4);
  else if (s.startsWith("98") && s.length === 12) s = s.slice(2);
  else if (s.startsWith("0") && s.length === 11) s = s.slice(1);

  if (!/^9\d{9}$/.test(s)) return null;
  return `+98${s}`;
}

/** "+989123456789" -> "۰۹۱۲ ۳۴۵ ۶۷۸۹" (display only). */
export function formatIranMobile(e164: string): string {
  const match = /^\+98(9\d{9})$/.exec(e164);
  if (!match) return toPersianDigits(e164);
  const local = `0${match[1]}`;
  return toPersianDigits(`${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`);
}
