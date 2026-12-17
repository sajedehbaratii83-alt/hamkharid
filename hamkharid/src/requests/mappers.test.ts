import { describe, expect, it } from "vitest";
import { mapMyRequestRow, mapOfferRow, mapRequestDetailRow, mapRequestRow, type OfferRow, type RequestDetailRow, type RequestRow } from "./mappers";

const now = new Date("2026-11-10T09:00:00Z");
const row: RequestRow = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "کتری",
  category_name: "خانه و آشپزخانه",
  category_slug: "home-kitchen",
  brand: null,
  quantity: 10,
  unit: "piece",
  target_unit_price_toman: 1_500_000,
  max_unit_price_toman: 1_700_000,
  delivery_city: "مشهد",
  needed_within_days: 10,
  urgency: "normal",
  status: "open",
  expires_at: new Date("2026-11-20T00:00:00Z"),
  created_at: new Date("2026-11-08T00:00:00Z"),
  supporter_qty: 14,
  supporter_count: 3,
  active_offer_count: 2,
  my_offer_status: null,
  is_demo: false,
};

describe("mapRequestRow", () => {
  it("aggregates demand and buyers (creator + supporters) and derives the status", () => {
    const r = mapRequestRow(row, now);
    expect(r.demandQuantity).toBe(24);
    expect(r.buyerCount).toBe(4);
    expect(r.activeOfferCount).toBe(2);
    expect(r.displayStatus).toBe("receiving_offers");
  });

  it("derives expired from time even if still stored as open", () => {
    expect(mapRequestRow(row, new Date("2026-11-21T00:00:00Z")).displayStatus).toBe("expired");
    expect(mapRequestRow({ ...row, active_offer_count: 0 }, now).displayStatus).toBe("waiting_offers");
  });
});

describe("mapRequestDetailRow", () => {
  it("adds the detail fields", () => {
    const detailRow: RequestDetailRow = {
      ...row,
      model: "K-220",
      reference_url: "https://example.com/p",
      description: "d",
      notes: "n",
      flexible_quantity: true,
      price_negotiable: true,
      delivery_method: "shipping",
      buyer_user_id: "u1",
      selected_offer_id: null,
      closed_at: null,
    };
    const d = mapRequestDetailRow(detailRow, now);
    expect(d.buyerUserId).toBe("u1");
    expect(d.flexibleQuantity).toBe(true);
    expect(d.selectedOfferId).toBeNull();
  });
});

describe("mapOfferRow", () => {
  const offerRow: OfferRow = {
    id: "o1",
    request_id: "r1",
    seller_profile_id: "s1",
    seller_name: "فروشگاه",
    seller_slug: "shop",
    seller_city: null,
    seller_since: new Date("2025-01-01T00:00:00Z"),
    min_quantity: 10,
    available_quantity: 50,
    tiers: [{ minQuantity: 10, unitPriceToman: 1_500_000 }],
    shipping_fee_toman: 0,
    delivery_days: 5,
    warranty_months: 12,
    terms: "",
    status: "submitted",
    version: 2,
    expires_at: new Date("2026-11-13T00:00:00Z"),
    created_at: now,
    updated_at: now,
    is_selected: false,
  };

  it("maps a valid offer", () => {
    expect(mapOfferRow(offerRow).tiers).toHaveLength(1);
    expect(mapOfferRow(offerRow).version).toBe(2);
  });

  it("fails loudly on corrupt tiers", () => {
    expect(() => mapOfferRow({ ...offerRow, tiers: [] })).toThrow();
    expect(() => mapOfferRow({ ...offerRow, tiers: null })).toThrow();
  });
});

describe("mapMyRequestRow", () => {
  it("derives status and demand", () => {
    const r = mapMyRequestRow(
      { id: "x", title: "t", status: "open", quantity: 5, unit: "piece", expires_at: new Date("2026-11-09T00:00:00Z"), created_at: now, active_offer_count: 3, supporter_qty: 2 },
      now,
    );
    expect(r.displayStatus).toBe("expired");
    expect(r.demandQuantity).toBe(7);
  });
});
