import { describe, expect, it } from "vitest";
import { makeStoreSlug, parseSellerRegistration } from "./seller-onboarding";

const form = (o: Record<string, string>) => ({ get: (n: string) => o[n], getAll: (n: string) => (o[n] === undefined ? [] : [o[n]]) });
const valid = { storeName: "فروشگاه لوازم خانگی", city: "مشهد", legalName: "علی رضایی", businessType: "individual" };

describe("parseSellerRegistration", () => {
  it("accepts the minimum valid input", () => {
    const r = parseSellerRegistration(form(valid));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toMatchObject({ storeName: "فروشگاه لوازم خانگی", description: null, serviceRegions: null, licenseNumber: null });
  });
  it("requires store name, city, legal name and business type", () => {
    const r = parseSellerRegistration(form({}));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["businessType", "city", "legalName", "storeName"]);
  });
  it("rejects a city that is not in the fixed list and a bad business type", () => {
    const r = parseSellerRegistration(form({ ...valid, city: "ناکجاآباد", businessType: "x" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual({ city: "invalid", businessType: "invalid" });
  });
  it("normalizes Persian digits in the license number and rejects strange characters", () => {
    const ok = parseSellerRegistration(form({ ...valid, licenseNumber: "۱۲۳۴۵-۶۷" }));
    expect(ok.ok && ok.data.licenseNumber).toBe("12345-67");
    const bad = parseSellerRegistration(form({ ...valid, licenseNumber: "<script>" }));
    expect(bad.ok).toBe(false);
  });
  it("strips control characters and limits length", () => {
    const r = parseSellerRegistration(form({ ...valid, storeName: "x".repeat(81) }));
    expect(r.ok).toBe(false);
    const c = parseSellerRegistration(form({ ...valid, storeName: "ab\u0000cd" }));
    expect(c.ok && c.data.storeName).toBe("abcd");
  });
});

describe("makeStoreSlug", () => {
  it("makes an ASCII slug that satisfies the database format", () => {
    const slug = makeStoreSlug("A1b2C3d4");
    expect(slug).toBe("shop-a1b2c3d4");
    expect(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)).toBe(true);
  });
  it("refuses weak randomness", () => {
    expect(() => makeStoreSlug("ab")).toThrow();
    expect(() => makeStoreSlug("!!!!!!!!")).toThrow();
  });
});
