import { describe, expect, it } from "vitest";
import {
  canTransition,
  checkInterest,
  computeSummary,
  currentTier,
  discountPercent,
  effectiveStatus,
  isTerminal,
  nextTier,
  progressPercent,
  remainingToThreshold,
  statusAfterDeadline,
  validateTiers,
  type GroupBuyStatus,
  type PriceTier,
} from "./group-buy";
import { groupBuyInputSchema } from "./group-buy.schema";

const tiers: PriceTier[] = [
  { minQuantity: 1, unitPriceToman: 1_500_000 },
  { minQuantity: 20, unitPriceToman: 1_450_000 },
  { minQuantity: 40, unitPriceToman: 1_380_000 },
];

describe("validateTiers", () => {
  it("accepts a proper descending ladder", () => {
    expect(validateTiers(tiers)).toEqual([]);
    expect(validateTiers([{ minQuantity: 1, unitPriceToman: 100 }])).toEqual([]);
  });

  it("rejects empty and invalid numbers", () => {
    expect(validateTiers([])).toEqual(["empty"]);
    expect(validateTiers([{ minQuantity: 1, unitPriceToman: 0 }])).toContain("invalid_number");
    expect(validateTiers([{ minQuantity: 1.5, unitPriceToman: 10 }])).toContain("invalid_number");
    expect(validateTiers([{ minQuantity: 1, unitPriceToman: 3_000_000_000 }])).toContain("invalid_number");
  });

  it("requires the first tier to start at 1", () => {
    expect(validateTiers([{ minQuantity: 10, unitPriceToman: 100 }])).toContain("first_tier_wrong_start");
  });

  it("can require a different first tier (offers start at their minimum order quantity)", () => {
    const offerTiers = [
      { minQuantity: 10, unitPriceToman: 100 },
      { minQuantity: 20, unitPriceToman: 90 },
    ];
    expect(validateTiers(offerTiers, { firstTierMinQuantity: 10 })).toEqual([]);
    expect(validateTiers(offerTiers)).toContain("first_tier_wrong_start");
    expect(validateTiers(offerTiers, { firstTierMinQuantity: 5 })).toContain("first_tier_wrong_start");
  });

  it("requires ascending quantities and strictly decreasing prices", () => {
    expect(
      validateTiers([
        { minQuantity: 1, unitPriceToman: 100 },
        { minQuantity: 1, unitPriceToman: 90 },
      ]),
    ).toContain("not_ascending");
    expect(
      validateTiers([
        { minQuantity: 1, unitPriceToman: 100 },
        { minQuantity: 5, unitPriceToman: 100 },
      ]),
    ).toContain("price_not_decreasing");
    expect(
      validateTiers([
        { minQuantity: 1, unitPriceToman: 100 },
        { minQuantity: 5, unitPriceToman: 120 },
      ]),
    ).toContain("price_not_decreasing");
  });

  it("rejects tiers above the maximum total quantity", () => {
    expect(validateTiers(tiers, { maxTotalQuantity: 30 })).toContain("exceeds_max_total_quantity");
    expect(validateTiers(tiers, { maxTotalQuantity: 40 })).toEqual([]);
  });
});

describe("currentTier / nextTier", () => {
  it("uses the first tier for zero or low quantity", () => {
    expect(currentTier(tiers, 0).unitPriceToman).toBe(1_500_000);
    expect(currentTier(tiers, 19).unitPriceToman).toBe(1_500_000);
  });

  it("moves up exactly at the tier boundary", () => {
    expect(currentTier(tiers, 20).unitPriceToman).toBe(1_450_000);
    expect(currentTier(tiers, 39).unitPriceToman).toBe(1_450_000);
    expect(currentTier(tiers, 40).unitPriceToman).toBe(1_380_000);
    expect(currentTier(tiers, 500).unitPriceToman).toBe(1_380_000);
  });

  it("does not depend on input order", () => {
    expect(currentTier([...tiers].reverse(), 25).unitPriceToman).toBe(1_450_000);
  });

  it("finds the next tier, or null at the last tier", () => {
    expect(nextTier(tiers, 5)?.minQuantity).toBe(20);
    expect(nextTier(tiers, 20)?.minQuantity).toBe(40);
    expect(nextTier(tiers, 40)).toBeNull();
  });

  it("throws without tiers", () => {
    expect(() => currentTier([], 3)).toThrow(RangeError);
  });
});

describe("progress and discount", () => {
  it("computes remaining and percent from confirmed quantity", () => {
    expect(remainingToThreshold(30, 24)).toBe(6);
    expect(remainingToThreshold(30, 40)).toBe(0);
    expect(progressPercent(24, 30)).toBe(80);
    expect(progressPercent(0, 30)).toBe(0);
    expect(progressPercent(99, 30)).toBe(100);
  });

  it("shows a discount only when the reference price is really higher", () => {
    expect(discountPercent(2_000_000, 1_650_000)).toBe(18);
    expect(discountPercent(1_650_000, 1_650_000)).toBeNull();
    expect(discountPercent(1_000_000, 1_650_000)).toBeNull();
    expect(discountPercent(null, 1_650_000)).toBeNull();
    expect(discountPercent(1_650_001, 1_650_000)).toBeNull(); // rounds below 1%
  });
});

describe("computeSummary", () => {
  it("uses integer arithmetic", () => {
    expect(computeSummary({ unitPriceToman: 1_650_000, quantity: 3, shippingFeeToman: 80_000 })).toEqual({
      unitPriceToman: 1_650_000,
      quantity: 3,
      subtotalToman: 4_950_000,
      shippingFeeToman: 80_000,
      totalToman: 5_030_000,
    });
  });

  it("rejects floats, negatives and zero quantity", () => {
    expect(() => computeSummary({ unitPriceToman: 10.5, quantity: 1, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeSummary({ unitPriceToman: 10, quantity: -1, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeSummary({ unitPriceToman: 10, quantity: 0, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeSummary({ unitPriceToman: 10, quantity: 1, shippingFeeToman: Number.NaN })).toThrow(RangeError);
  });

  it("rejects totals beyond the safe integer range", () => {
    expect(() =>
      computeSummary({ unitPriceToman: Number.MAX_SAFE_INTEGER, quantity: 2, shippingFeeToman: 0 }),
    ).toThrow(RangeError);
  });
});

describe("effectiveStatus", () => {
  const startsAt = new Date("2026-11-01T00:00:00Z");
  const endsAt = new Date("2026-11-20T00:00:00Z");
  const base = { minTotalQuantity: 30, confirmedQuantity: 10, startsAt, endsAt };
  const at = (iso: string) => new Date(iso);

  it("is upcoming before the start", () => {
    expect(effectiveStatus({ ...base, status: "active" }, at("2026-10-30T00:00:00Z"))).toBe("upcoming");
  });

  it("is active while open and below the threshold", () => {
    expect(effectiveStatus({ ...base, status: "active" }, at("2026-11-10T00:00:00Z"))).toBe("active");
  });

  it("is threshold_reached when confirmed >= threshold (even if stored as active)", () => {
    expect(effectiveStatus({ ...base, status: "active", confirmedQuantity: 30 }, at("2026-11-10T00:00:00Z"))).toBe(
      "threshold_reached",
    );
  });

  it("resolves at the deadline even if the stored status lags", () => {
    const afterEnd = at("2026-11-20T00:00:00Z");
    expect(effectiveStatus({ ...base, status: "active", confirmedQuantity: 29 }, afterEnd)).toBe("expired_failed");
    expect(effectiveStatus({ ...base, status: "active", confirmedQuantity: 30 }, afterEnd)).toBe("closed_successful");
    expect(effectiveStatus({ ...base, status: "threshold_reached", confirmedQuantity: 35 }, afterEnd)).toBe("closed_successful");
  });

  it("leaves draft, cancelled and finished statuses alone", () => {
    for (const status of ["draft", "cancelled", "closed_successful", "expired_failed"] as GroupBuyStatus[]) {
      expect(effectiveStatus({ ...base, status }, at("2026-11-10T00:00:00Z"))).toBe(status);
    }
  });
});

describe("transitions", () => {
  it("allows the intended lifecycle", () => {
    expect(canTransition("draft", "active")).toBe(true);
    expect(canTransition("active", "threshold_reached")).toBe(true);
    expect(canTransition("threshold_reached", "closed_successful")).toBe(true);
    expect(canTransition("active", "expired_failed")).toBe(true);
    expect(canTransition("threshold_reached", "active")).toBe(true);
  });

  it("forbids shortcuts and leaving terminal states", () => {
    expect(canTransition("draft", "closed_successful")).toBe(false);
    expect(canTransition("active", "closed_successful")).toBe(false);
    expect(canTransition("expired_failed", "active")).toBe(false);
    expect(canTransition("cancelled", "active")).toBe(false);
    expect(isTerminal("closed_successful")).toBe(true);
    expect(isTerminal("active")).toBe(false);
  });

  it("statusAfterDeadline is idempotent and only acts after the deadline", () => {
    const endsAt = new Date("2026-11-20T00:00:00Z");
    const base = { minTotalQuantity: 30, confirmedQuantity: 10, startsAt: new Date("2026-11-01T00:00:00Z"), endsAt };
    expect(statusAfterDeadline({ ...base, status: "active" }, new Date("2026-11-19T23:59:59Z"))).toBeNull();
    expect(statusAfterDeadline({ ...base, status: "active" }, endsAt)).toBe("expired_failed");
    expect(statusAfterDeadline({ ...base, status: "active", confirmedQuantity: 30 }, endsAt)).toBe("closed_successful");
    expect(statusAfterDeadline({ ...base, status: "expired_failed" }, endsAt)).toBeNull();
    expect(statusAfterDeadline({ ...base, status: "draft" }, endsAt)).toBeNull();
  });
});

describe("checkInterest", () => {
  const ok = {
    displayStatus: "active" as const,
    quantity: 2,
    minPerBuyer: 1,
    maxPerBuyer: 5,
    maxTotalQuantity: 100,
    confirmedQuantity: 10,
    isOwnListing: false,
  };

  it("accepts a valid request on an open group", () => {
    expect(checkInterest(ok)).toEqual({ ok: true });
    expect(checkInterest({ ...ok, displayStatus: "threshold_reached" })).toEqual({ ok: true });
  });

  it("refuses by status", () => {
    expect(checkInterest({ ...ok, displayStatus: "upcoming" })).toEqual({ ok: false, code: "not_started" });
    expect(checkInterest({ ...ok, displayStatus: "expired_failed" })).toEqual({ ok: false, code: "ended" });
    expect(checkInterest({ ...ok, displayStatus: "closed_successful" })).toEqual({ ok: false, code: "ended" });
    expect(checkInterest({ ...ok, displayStatus: "cancelled" })).toEqual({ ok: false, code: "ended" });
    expect(checkInterest({ ...ok, displayStatus: "draft" })).toEqual({ ok: false, code: "not_open" });
  });

  it("refuses the seller joining their own listing", () => {
    expect(checkInterest({ ...ok, isOwnListing: true })).toEqual({ ok: false, code: "own_listing" });
  });

  it("enforces per-buyer limits and integer quantity", () => {
    expect(checkInterest({ ...ok, quantity: 0 })).toEqual({ ok: false, code: "quantity_out_of_range" });
    expect(checkInterest({ ...ok, quantity: 6 })).toEqual({ ok: false, code: "quantity_out_of_range" });
    expect(checkInterest({ ...ok, quantity: 1.5 })).toEqual({ ok: false, code: "quantity_out_of_range" });
    expect(checkInterest({ ...ok, quantity: Number.NaN })).toEqual({ ok: false, code: "quantity_out_of_range" });
    expect(checkInterest({ ...ok, maxPerBuyer: null, quantity: 500 })).toEqual({ ok: true });
  });

  it("refuses when the group is full", () => {
    expect(checkInterest({ ...ok, confirmedQuantity: 100 })).toEqual({ ok: false, code: "full" });
  });
});

describe("groupBuyInputSchema", () => {
  const valid = {
    minTotalQuantity: 30,
    startsAt: new Date("2026-11-01T00:00:00Z"),
    endsAt: new Date("2026-11-20T00:00:00Z"),
    tiers,
  };

  it("accepts valid input and fills defaults", () => {
    const parsed = groupBuyInputSchema.parse(valid);
    expect(parsed.minPerBuyer).toBe(1);
    expect(parsed.shippingFeeToman).toBe(0);
    expect(parsed.maxTotalQuantity).toBeNull();
  });

  it("rejects bad dates, tiers and limits", () => {
    expect(groupBuyInputSchema.safeParse({ ...valid, endsAt: valid.startsAt }).success).toBe(false);
    expect(groupBuyInputSchema.safeParse({ ...valid, tiers: [{ minQuantity: 5, unitPriceToman: 10 }] }).success).toBe(false);
    expect(groupBuyInputSchema.safeParse({ ...valid, maxTotalQuantity: 10 }).success).toBe(false);
    expect(groupBuyInputSchema.safeParse({ ...valid, minPerBuyer: 5, maxPerBuyer: 2 }).success).toBe(false);
    expect(groupBuyInputSchema.safeParse({ ...valid, deliveryDaysMin: 3 }).success).toBe(false);
    expect(groupBuyInputSchema.safeParse({ ...valid, deliveryDaysMin: 5, deliveryDaysMax: 3 }).success).toBe(false);
    expect(groupBuyInputSchema.safeParse({ ...valid, minTotalQuantity: 0 }).success).toBe(false);
  });
});
