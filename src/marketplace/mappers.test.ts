import { describe, expect, it } from "vitest";
import { mapDetailRow, mapSummaryRow, type DetailRow, type SummaryRow } from "./mappers";

const now = new Date("2026-11-10T09:00:00Z");

const row: SummaryRow = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "کتری برقی",
  brand: null,
  category_name: "خانه و آشپزخانه",
  category_slug: "home-kitchen",
  seller_name: "فروشگاه",
  seller_slug: "shop",
  image_url: null,
  image_alt: null,
  status: "active",
  min_total_quantity: 30,
  max_total_quantity: null,
  confirmed_qty: 24,
  confirmed_buyers: 9,
  tiers: [
    { minQuantity: 1, unitPriceToman: 1_700_000 },
    { minQuantity: 20, unitPriceToman: 1_650_000 },
    { minQuantity: 40, unitPriceToman: 1_500_000 },
  ],
  reference_price_toman: 2_000_000,
  shipping_fee_toman: 80_000,
  starts_at: new Date("2026-11-01T00:00:00Z"),
  ends_at: new Date("2026-11-20T00:00:00Z"),
  is_demo: false,
};

describe("mapSummaryRow", () => {
  it("derives price, progress and status from confirmed quantity", () => {
    const s = mapSummaryRow(row, now);
    expect(s.currentUnitPriceToman).toBe(1_650_000);
    expect(s.nextTier?.minQuantity).toBe(40);
    expect(s.progressPercent).toBe(80);
    expect(s.displayStatus).toBe("active");
    expect(s.discountPercent).toBe(18);
  });

  it("shows no discount without a real reference price", () => {
    expect(mapSummaryRow({ ...row, reference_price_toman: null }, now).discountPercent).toBeNull();
  });

  it("derives the final status once the deadline has passed", () => {
    const later = new Date("2026-11-21T00:00:00Z");
    expect(mapSummaryRow(row, later).displayStatus).toBe("expired_failed");
    expect(mapSummaryRow({ ...row, confirmed_qty: 30 }, later).displayStatus).toBe("closed_successful");
  });

  it("fails loudly on corrupt tier data", () => {
    expect(() => mapSummaryRow({ ...row, tiers: [] }, now)).toThrow();
    expect(() => mapSummaryRow({ ...row, tiers: "nope" }, now)).toThrow();
    expect(() => mapSummaryRow({ ...row, tiers: [{ minQuantity: "1", unitPriceToman: 5 }] }, now)).toThrow();
  });
});

describe("mapDetailRow", () => {
  const detail: DetailRow = {
    ...row,
    model: "K-220",
    description: "توضیحات",
    specs: [{ label: "ظرفیت", value: "۱.۸ لیتر" }],
    warranty_months: 12,
    media: [{ url: "https://example.com/a.jpg", alt: "کتری", width: 800, height: 600 }],
    min_per_buyer: 1,
    max_per_buyer: 5,
    delivery_days_min: 3,
    delivery_days_max: 7,
    coverage: "سراسر کشور",
    interested_qty: 4,
    interested_buyers: 2,
    seller_city: "مشهد",
    seller_description: null,
    seller_since: new Date("2025-01-01T00:00:00Z"),
  };

  it("maps extra fields and keeps interested separate from confirmed", () => {
    const d = mapDetailRow(detail, now);
    expect(d.confirmedQuantity).toBe(24);
    expect(d.interestedQuantity).toBe(4);
    expect(d.media).toHaveLength(1);
    expect(d.specs[0]?.label).toBe("ظرفیت");
    expect(d.seller.city).toBe("مشهد");
  });

  it("drops invalid media (non-https) and bad specs instead of crashing", () => {
    const d = mapDetailRow(
      { ...detail, media: [{ url: "javascript:alert(1)", alt: "x", width: null, height: null }], specs: "bad" },
      now,
    );
    expect(d.media).toEqual([]);
    expect(d.specs).toEqual([]);
  });
});
