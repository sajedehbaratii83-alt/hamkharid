import { describe, expect, it } from "vitest";
import { listingWindow, parseListingForm } from "./listing";

const form = (o: Record<string, string>) => ({ get: (n: string) => o[n], getAll: (n: string) => (o[n] === undefined ? [] : [o[n]]) });
const valid: Record<string, string> = {
  title: "کتری برقی استیل",
  categorySlug: "home-appliances",
  description: "کتری برقی با بدنه استیل ضد زنگ",
  durationDays: "۱۴",
  minTotalQuantity: "30",
  tier1Price: "۱٬۶۵۰٬۰۰۰",
  tier2Min: "40",
  tier2Price: "1,500,000",
};

describe("parseListingForm", () => {
  it("accepts a valid listing and forces the first tier to start at 1", () => {
    const r = parseListingForm(form(valid));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.group.tiers).toEqual([
        { minQuantity: 1, unitPriceToman: 1_650_000 },
        { minQuantity: 40, unitPriceToman: 1_500_000 },
      ]);
      expect(r.data.group.durationDays).toBe(14);
      expect(r.data.group.minPerBuyer).toBe(1);
      expect(r.data.group.shippingFeeToman).toBe(0);
    }
  });
  it("ignores a user-supplied start for tier 1", () => {
    const r = parseListingForm(form({ ...valid, tier1Min: "5" }));
    expect(r.ok && r.data.group.tiers[0]?.minQuantity).toBe(1);
  });
  it("requires the core fields", () => {
    const r = parseListingForm(form({}));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      for (const f of ["title", "categorySlug", "description", "durationDays", "minTotalQuantity", "tier1Price"]) expect(f in r.errors).toBe(true);
    }
  });
  it("rejects a duration above 60 days or below 1", () => {
    expect(parseListingForm(form({ ...valid, durationDays: "61" })).ok).toBe(false);
    expect(parseListingForm(form({ ...valid, durationDays: "0" })).ok).toBe(false);
  });
  it("rejects tiers where the price does not drop or quantities do not rise", () => {
    const flat = parseListingForm(form({ ...valid, tier2Price: "1650000" }));
    expect(flat.ok).toBe(false);
    if (!flat.ok) expect(flat.errors.tiers).toBe("tier_order");
    const desc = parseListingForm(form({ ...valid, tier2Min: "1" }));
    expect(desc.ok).toBe(false);
  });
  it("treats a half-filled tier row as an error and a fully empty row as absent", () => {
    const half = parseListingForm(form({ ...valid, tier3Min: "60" }));
    expect(half.ok).toBe(false);
    if (!half.ok) expect(half.errors.tier3Price).toBe("required");
    expect(parseListingForm(form({ ...valid, tier3Min: "", tier3Price: "" })).ok).toBe(true);
  });
  it("rejects a tier above the maximum total quantity", () => {
    const r = parseListingForm(form({ ...valid, maxTotalQuantity: "35" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.tiers).toBe("out_of_range");
  });
  it("rejects a reference price that is not above the best group price (no fake discounts)", () => {
    expect(parseListingForm(form({ ...valid, referencePriceToman: "1650000" })).ok).toBe(false);
    expect(parseListingForm(form({ ...valid, referencePriceToman: "2000000" })).ok).toBe(true);
  });
  it("needs both delivery days or none, in order", () => {
    expect(parseListingForm(form({ ...valid, deliveryDaysMin: "3" })).ok).toBe(false);
    expect(parseListingForm(form({ ...valid, deliveryDaysMin: "7", deliveryDaysMax: "3" })).ok).toBe(false);
    expect(parseListingForm(form({ ...valid, deliveryDaysMin: "3", deliveryDaysMax: "7" })).ok).toBe(true);
  });
  it("rejects floats and junk in numbers, and a bad category slug", () => {
    expect(parseListingForm(form({ ...valid, minTotalQuantity: "1.5" })).ok).toBe(false);
    expect(parseListingForm(form({ ...valid, tier1Price: "abc" })).ok).toBe(false);
    expect(parseListingForm(form({ ...valid, categorySlug: "../x" })).ok).toBe(false);
  });
  it("max per buyer cannot be below min per buyer", () => {
    expect(parseListingForm(form({ ...valid, minPerBuyer: "5", maxPerBuyer: "2" })).ok).toBe(false);
  });
});

describe("listingWindow", () => {
  it("starts now and ends after the chosen number of days", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    const w = listingWindow(now, 14);
    expect(w.startsAt.getTime()).toBe(now.getTime());
    expect(w.endsAt.toISOString()).toBe("2026-12-13T10:00:00.000Z");
  });
});
