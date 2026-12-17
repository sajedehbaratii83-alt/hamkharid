import { describe, expect, it } from "vitest";
import { cleanText, parseOfferForm, parseRequestForm, type FormLike } from "./request.schema";

class Form implements FormLike {
  private data = new Map<string, unknown[]>();
  constructor(entries: Record<string, unknown | unknown[]>) {
    for (const [k, v] of Object.entries(entries)) this.data.set(k, Array.isArray(v) ? v : [v]);
  }
  get(name: string) {
    return this.data.get(name)?.[0] ?? null;
  }
  getAll(name: string) {
    return this.data.get(name) ?? [];
  }
}

const validRequest = {
  title: "کتری برقی استیل",
  categorySlug: "home-kitchen",
  quantity: "10",
  deliveryCity: "مشهد",
  neededWithinDays: "10",
};

const validOffer = {
  minQuantity: "10",
  availableQuantity: "50",
  baseUnitPrice: "1500000",
  shippingFee: "120000",
  deliveryDays: "5",
};

describe("cleanText", () => {
  it("trims, normalizes line breaks and removes control characters", () => {
    expect(cleanText("  a\r\nb\u0000c\u0007  ")).toBe("a\nbc");
  });
  it("never trusts non-strings", () => {
    expect(cleanText(null)).toBe("");
    expect(cleanText(42)).toBe("");
    expect(cleanText({ toString: () => "x" })).toBe("");
  });
});

describe("parseRequestForm", () => {
  it("accepts the minimum valid input and applies defaults", () => {
    const result = parseRequestForm(new Form(validRequest));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toMatchObject({
        title: "کتری برقی استیل",
        quantity: 10,
        unit: "piece",
        deliveryMethod: "shipping",
        urgency: "normal",
        expiresInDays: 14,
        flexibleQuantity: false,
        priceNegotiable: false,
        targetUnitPriceToman: null,
        maxUnitPriceToman: null,
        brand: null,
        referenceUrl: null,
      });
    }
  });

  it("understands Persian digits and thousands separators in numbers", () => {
    const r = parseRequestForm(
      new Form({ ...validRequest, quantity: "۱۰", targetUnitPrice: "۱٬۵۰۰٬۰۰۰", maxUnitPrice: "1,700,000", neededWithinDays: "۷" }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.quantity).toBe(10);
      expect(r.data.targetUnitPriceToman).toBe(1_500_000);
      expect(r.data.maxUnitPriceToman).toBe(1_700_000);
      expect(r.data.neededWithinDays).toBe(7);
    }
  });

  it("reports one error code per bad field", () => {
    const r = parseRequestForm(
      new Form({ title: "ab", categorySlug: "Bad Slug", quantity: "0", deliveryCity: "ناکجاآباد", neededWithinDays: "11" }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toEqual({
        title: "too_short",
        categorySlug: "invalid",
        quantity: "out_of_range",
        deliveryCity: "invalid",
        neededWithinDays: "invalid",
      });
    }
  });

  it("requires title, category, quantity, city", () => {
    const r = parseRequestForm(new Form({ neededWithinDays: "3" }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toMatchObject({ title: "required", categorySlug: "required", quantity: "required", deliveryCity: "required" });
    }
  });

  it("rejects non-numeric, float, negative and huge quantities", () => {
    for (const quantity of ["abc", "1.5", "-3", "1e3", "100001", "99999999999999999999"]) {
      const r = parseRequestForm(new Form({ ...validRequest, quantity }));
      expect(r.ok).toBe(false);
    }
  });

  it("max price must not be below the target price", () => {
    const r = parseRequestForm(new Form({ ...validRequest, targetUnitPrice: "2000000", maxUnitPrice: "1500000" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.maxUnitPrice).toBe("price_order");
    expect(parseRequestForm(new Form({ ...validRequest, targetUnitPrice: "1500000", maxUnitPrice: "1500000" })).ok).toBe(true);
  });

  it("enforces text length limits", () => {
    expect(parseRequestForm(new Form({ ...validRequest, description: "x".repeat(501) })).ok).toBe(false);
    expect(parseRequestForm(new Form({ ...validRequest, description: "x".repeat(500) })).ok).toBe(true);
    expect(parseRequestForm(new Form({ ...validRequest, notes: "x".repeat(1001) })).ok).toBe(false);
    expect(parseRequestForm(new Form({ ...validRequest, title: "x".repeat(151) })).ok).toBe(false);
  });

  it("accepts only https reference links without credentials", () => {
    expect(parseRequestForm(new Form({ ...validRequest, referenceUrl: "https://example.com/p/1" })).ok).toBe(true);
    for (const bad of ["http://example.com", "javascript:alert(1)", "https://user:pw@example.com", "ftp://x.com", "https://localhost", "not a url"]) {
      const r = parseRequestForm(new Form({ ...validRequest, referenceUrl: bad }));
      expect(r.ok).toBe(false);
    }
  });

  it("rejects values outside the allowed option lists", () => {
    for (const patch of [{ unit: "ton" }, { deliveryMethod: "drone" }, { urgency: "now" }, { expiresInDays: "365" }]) {
      expect(parseRequestForm(new Form({ ...validRequest, ...patch })).ok).toBe(false);
    }
  });

  it("keeps HTML as plain text (escaping happens at render) and strips control characters", () => {
    const r = parseRequestForm(new Form({ ...validRequest, description: "<script>alert(1)</script>\u0000" }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.description).toBe("<script>alert(1)</script>");
  });

  it("ignores unexpected fields (no mass assignment)", () => {
    const r = parseRequestForm(new Form({ ...validRequest, status: "converted_to_order", buyerUserId: "x", selectedOfferId: "y" }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(Object.keys(r.data)).not.toContain("status");
  });

  it("checkboxes accept on/1/true only", () => {
    const on = parseRequestForm(new Form({ ...validRequest, flexibleQuantity: "on", priceNegotiable: "1" }));
    expect(on.ok && on.data.flexibleQuantity && on.data.priceNegotiable).toBe(true);
    const off = parseRequestForm(new Form({ ...validRequest, flexibleQuantity: "yes" }));
    expect(off.ok && off.data.flexibleQuantity).toBe(false);
  });
});

describe("parseOfferForm", () => {
  it("accepts a valid single-price offer", () => {
    const r = parseOfferForm(new Form(validOffer));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.tiers).toEqual([{ minQuantity: 10, unitPriceToman: 1_500_000 }]);
      expect(r.data.validityDays).toBe(3);
      expect(r.data.warrantyMonths).toBeNull();
    }
  });

  it("builds volume tiers starting at the minimum quantity (extras sorted)", () => {
    const r = parseOfferForm(new Form({ ...validOffer, tierMin: ["40", "20", ""], tierPrice: ["۱٬۳۸۰٬۰۰۰", "1450000", ""] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.tiers).toEqual([
        { minQuantity: 10, unitPriceToman: 1_500_000 },
        { minQuantity: 20, unitPriceToman: 1_450_000 },
        { minQuantity: 40, unitPriceToman: 1_380_000 },
      ]);
    }
  });

  it("rejects tiers whose price does not decrease, duplicates, or half-filled rows", () => {
    const up = parseOfferForm(new Form({ ...validOffer, tierMin: ["20"], tierPrice: ["1600000"] }));
    expect(up.ok).toBe(false);
    if (!up.ok) expect(up.errors.tiers).toBe("tier_order");

    const dup = parseOfferForm(new Form({ ...validOffer, tierMin: ["10"], tierPrice: ["1400000"] }));
    expect(dup.ok).toBe(false);

    const half = parseOfferForm(new Form({ ...validOffer, tierMin: ["20"], tierPrice: [""] }));
    expect(half.ok).toBe(false);
    if (!half.ok) expect(half.errors.tiers).toBe("invalid");
  });

  it("rejects tiers above the available quantity and too many tiers", () => {
    const above = parseOfferForm(new Form({ ...validOffer, tierMin: ["60"], tierPrice: ["1000000"] }));
    expect(above.ok).toBe(false);
    if (!above.ok) expect(above.errors.tiers).toBe("out_of_range");

    const many = parseOfferForm(
      new Form({ ...validOffer, tierMin: ["11", "12", "13", "14", "15", "16"], tierPrice: ["9", "8", "7", "6", "5", "4"] }),
    );
    expect(many.ok).toBe(false);
  });

  it("available quantity cannot be below the minimum", () => {
    const r = parseOfferForm(new Form({ ...validOffer, minQuantity: "30", availableQuantity: "20" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.availableQuantity).toBe("min_above_available");
  });

  it("validates ranges (shipping, delivery days, warranty, validity) and zero shipping is allowed", () => {
    expect(parseOfferForm(new Form({ ...validOffer, shippingFee: "0" })).ok).toBe(true);
    expect(parseOfferForm(new Form({ ...validOffer, shippingFee: "-1" })).ok).toBe(false);
    expect(parseOfferForm(new Form({ ...validOffer, deliveryDays: "0" })).ok).toBe(false);
    expect(parseOfferForm(new Form({ ...validOffer, deliveryDays: "91" })).ok).toBe(false);
    expect(parseOfferForm(new Form({ ...validOffer, warrantyMonths: "121" })).ok).toBe(false);
    expect(parseOfferForm(new Form({ ...validOffer, warrantyMonths: "12" })).ok).toBe(true);
    expect(parseOfferForm(new Form({ ...validOffer, validityDays: "30" })).ok).toBe(false);
    expect(parseOfferForm(new Form({ ...validOffer, terms: "x".repeat(1001) })).ok).toBe(false);
  });

  it("requires the core fields", () => {
    const r = parseOfferForm(new Form({}));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toMatchObject({
        minQuantity: "required",
        availableQuantity: "required",
        baseUnitPrice: "required",
        shippingFee: "required",
        deliveryDays: "required",
      });
    }
  });

  it("ignores unexpected fields (no mass assignment of status/version/seller)", () => {
    const r = parseOfferForm(new Form({ ...validOffer, status: "selected", version: "99", sellerProfileId: "x" }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(Object.keys(r.data)).not.toContain("status");
  });
});
