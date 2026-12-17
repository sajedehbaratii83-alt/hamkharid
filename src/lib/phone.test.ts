import { describe, expect, it } from "vitest";
import { formatIranMobile, normalizeIranMobile } from "./phone";

describe("normalizeIranMobile", () => {
  it("accepts all common formats and returns the same E.164", () => {
    const expected = "+989123456789";
    for (const input of [
      "09123456789",
      "9123456789",
      "+989123456789",
      "00989123456789",
      "989123456789",
      "۰۹۱۲۳۴۵۶۷۸۹",
      "٠٩١٢٣٤٥٦٧٨٩",
      "0912 345 6789",
      "0912-345-6789",
      " (0912) 345 6789 ",
      "\u200e09123456789\u200f",
    ]) {
      expect(normalizeIranMobile(input)).toBe(expected);
    }
  });

  it("rejects invalid numbers", () => {
    for (const input of [
      "",
      "0912345678", // too short
      "091234567890", // too long
      "02112345678", // landline
      "08123456789", // not a mobile prefix
    ]) {
      expect(normalizeIranMobile(input)).toBeNull();
    }
    expect(normalizeIranMobile("0912abc6789")).toBeNull();
    expect(normalizeIranMobile("+19123456789")).toBeNull();
    expect(normalizeIranMobile("+9809123456789")).toBeNull();
  });
});

describe("formatIranMobile", () => {
  it("formats with Persian digits", () => {
    expect(formatIranMobile("+989123456789")).toBe("۰۹۱۲ ۳۴۵ ۶۷۸۹");
  });
});
