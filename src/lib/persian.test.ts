import { describe, expect, it } from "vitest";
import {
  formatJalaliDate,
  formatNumber,
  formatRemaining,
  formatToman,
  normalizeDigits,
  normalizeSearchText,
  parseWholeNumber,
  toPercent,
  toPersianDigits,
} from "./persian";

describe("normalizeDigits / toPersianDigits", () => {
  it("converts Persian and Arabic-Indic digits to Latin", () => {
    expect(normalizeDigits("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(normalizeDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(normalizeDigits("abc ۱۲ 3")).toBe("abc 12 3");
  });

  it("converts Latin digits to Persian", () => {
    expect(toPersianDigits(1405)).toBe("۱۴۰۵");
    expect(toPersianDigits("a1b2")).toBe("a۱b۲");
  });

  it("round-trips", () => {
    expect(normalizeDigits(toPersianDigits("1234567890"))).toBe("1234567890");
  });
});

describe("money and numbers", () => {
  it("formats numbers with Persian digits and separators", () => {
    const out = formatNumber(1650000);
    expect(out).not.toMatch(/[0-9]/);
    expect(normalizeDigits(out).replace(/\D/g, "")).toBe("1650000");
  });

  it("formats toman", () => {
    expect(formatToman(80000).endsWith("تومان")).toBe(true);
  });

  it("rejects non-integer money", () => {
    expect(() => formatToman(10.5)).toThrow(RangeError);
    expect(() => formatToman(Number.NaN)).toThrow(RangeError);
  });

  it("parses whole numbers typed in any digit style", () => {
    expect(parseWholeNumber("۱٬۶۵۰٬۰۰۰")).toBe(1650000);
    expect(parseWholeNumber("1,650,000")).toBe(1650000);
    expect(parseWholeNumber(" ۱۰ ")).toBe(10);
  });

  it("accepts a separator only as proper thousands grouping (never turns 1.5 into 15)", () => {
    expect(parseWholeNumber("1.650.000")).toBe(1650000);
    expect(parseWholeNumber("۱٬۰۰۰")).toBe(1000);
    for (const bad of ["1.5", "1,5", "12,34", "1,6500", ",123", "1,,000", "1.", "٫5"]) {
      expect(parseWholeNumber(bad)).toBeNull();
    }
  });

  it("returns null for invalid numbers", () => {
    expect(parseWholeNumber("")).toBeNull();
    expect(parseWholeNumber("12a")).toBeNull();
    expect(parseWholeNumber("-5")).toBeNull();
    expect(parseWholeNumber("1.5e3")).toBeNull();
  });
});

describe("normalizeSearchText", () => {
  it("unifies Arabic/Persian letter variants", () => {
    expect(normalizeSearchText("كتري")).toBe(normalizeSearchText("کتری"));
  });

  it("removes ZWNJ and normalizes digits and spacing", () => {
    expect(normalizeSearchText("  هدفون\u200cبی‌سیم   ۲۲۰ ")).toBe("هدفونبیسیم 220");
  });

  it("lowercases latin", () => {
    expect(normalizeSearchText("Philips K-220")).toBe("philips k-220");
  });
});

describe("dates and time", () => {
  it("formats a Jalali date in Tehran time", () => {
    // 2026-03-21 11:30 Tehran = 1 Farvardin 1405
    const out = formatJalaliDate(new Date("2026-03-21T08:00:00Z"));
    expect(out).toContain("۱۴۰۵");
    expect(out).toContain("فروردین");
  });

  it("throws on invalid dates", () => {
    expect(() => formatJalaliDate("not a date")).toThrow(RangeError);
  });

  it("formats remaining time", () => {
    const hour = 3_600_000;
    expect(formatRemaining(2 * 24 * hour + 5 * hour)).toBe("۲ روز و ۵ ساعت");
    expect(formatRemaining(24 * hour)).toBe("۱ روز");
    expect(formatRemaining(3 * hour + 10 * 60_000)).toBe("۳ ساعت");
    expect(formatRemaining(40 * 60_000)).toBe("۴۰ دقیقه");
    expect(formatRemaining(0)).toBe("پایان‌یافته");
    expect(formatRemaining(-5)).toBe("پایان‌یافته");
  });
});

describe("toPercent", () => {
  it("clamps and rounds", () => {
    expect(toPercent(24, 30)).toBe(80);
    expect(toPercent(45, 30)).toBe(100);
    expect(toPercent(-3, 30)).toBe(0);
  });

  it("is safe with zero target", () => {
    expect(toPercent(5, 0)).toBe(0);
  });
});
