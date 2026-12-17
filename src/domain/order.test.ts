import { describe, expect, it } from "vitest";
import {
  canTransitionOrder,
  CAPACITY_STATUSES,
  computeOrderAmounts,
  confirmedQuantity,
  decideBuyerCancel,
  isPaymentWindowOver,
  isReadyToComplete,
  isTerminalOrder,
  nextStatusFor,
  ORDER_STATUSES,
  planGroupSettlement,
  priceAdjustmentRefund,
  refundableAmount,
  type OrderStatus,
  type SettlementOrder,
} from "./order";
import type { PaymentPolicy } from "./payment-policy";

const policy: PaymentPolicy = {
  groupBuyPaymentTiming: "pay_on_join",
  groupBuyPriceRule: "final_tier_for_all",
  groupBuyFailedThreshold: "refund_all",
  groupBuyWithdrawBeforeClose: true,
  buyerCancelUntil: "before_shipping",
  orderPaymentWindowMinutes: 30,
  completionGraceDays: 0,
};

describe("order state machine", () => {
  it("allows the intended lifecycle", () => {
    const path: OrderStatus[] = ["pending_payment", "paid", "processing", "shipped", "delivered", "completed"];
    for (let i = 0; i < path.length - 1; i++) expect(canTransitionOrder(path[i] as OrderStatus, path[i + 1] as OrderStatus)).toBe(true);
    expect(canTransitionOrder("pending_payment", "awaiting_group")).toBe(true);
    expect(canTransitionOrder("awaiting_group", "paid")).toBe(true);
    expect(canTransitionOrder("awaiting_group", "refund_pending")).toBe(true);
    expect(canTransitionOrder("refund_pending", "refunded")).toBe(true);
  });

  it("forbids shortcuts, going backwards and leaving terminal states", () => {
    expect(canTransitionOrder("pending_payment", "shipped")).toBe(false);
    expect(canTransitionOrder("paid", "shipped")).toBe(false); // must be "processing" first
    expect(canTransitionOrder("processing", "delivered")).toBe(false); // must be shipped first
    expect(canTransitionOrder("awaiting_group", "processing")).toBe(false); // cannot ship before the group closes
    expect(canTransitionOrder("awaiting_group", "shipped")).toBe(false);
    expect(canTransitionOrder("shipped", "completed")).toBe(false); // buyer confirmation first
    expect(canTransitionOrder("paid", "completed")).toBe(false);
    expect(canTransitionOrder("shipped", "refund_pending")).toBe(false); // no refund once shipped
    expect(canTransitionOrder("processing", "paid")).toBe(false);
    expect(canTransitionOrder("refunded", "paid")).toBe(false);
    for (const status of ["completed", "cancelled", "refunded", "expired"] as OrderStatus[]) {
      expect(isTerminalOrder(status)).toBe(true);
      for (const to of ORDER_STATUSES) expect(canTransitionOrder(status, to)).toBe(false);
    }
  });

  it("counts only paid, non-cancelled orders as confirmed quantity", () => {
    const orders = ORDER_STATUSES.map((status) => ({ status, quantity: 1 }));
    expect(confirmedQuantity(orders)).toBe(6); // awaiting_group, paid, processing, shipped, delivered, completed
    expect(confirmedQuantity([{ status: "pending_payment", quantity: 9 }])).toBe(0);
    expect(confirmedQuantity([{ status: "refund_pending", quantity: 9 }])).toBe(0);
    expect(CAPACITY_STATUSES).toContain("pending_payment");
  });
});

describe("computeOrderAmounts", () => {
  it("uses integer arithmetic and adds shipping once", () => {
    expect(computeOrderAmounts({ unitPriceToman: 1_650_000, quantity: 3, shippingFeeToman: 80_000 })).toEqual({
      unitPriceToman: 1_650_000,
      quantity: 3,
      subtotalToman: 4_950_000,
      shippingFeeToman: 80_000,
      totalToman: 5_030_000,
    });
  });

  it("rejects floats, negatives, zero and overflow", () => {
    expect(() => computeOrderAmounts({ unitPriceToman: 10.5, quantity: 1, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeOrderAmounts({ unitPriceToman: -1, quantity: 1, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeOrderAmounts({ unitPriceToman: 1, quantity: 0, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeOrderAmounts({ unitPriceToman: 1_000_000_000, quantity: 5, shippingFeeToman: 0 })).toThrow(RangeError);
    expect(() => computeOrderAmounts({ unitPriceToman: 5, quantity: 1, shippingFeeToman: Number.NaN })).toThrow(RangeError);
  });
});

describe("decideBuyerCancel", () => {
  const d = (status: OrderStatus, p: Partial<PaymentPolicy> = {}) => decideBuyerCancel({ status, type: "rfq" }, { ...policy, ...p });

  it("unpaid orders can always be cancelled without a refund", () => {
    expect(d("pending_payment")).toEqual({ allowed: true, refund: false, nextStatus: "cancelled" });
  });

  it("paid orders are cancellable with a full refund", () => {
    expect(d("paid")).toEqual({ allowed: true, refund: true, nextStatus: "refund_pending" });
  });

  it("withdrawing from an open group follows the policy", () => {
    expect(d("awaiting_group")).toEqual({ allowed: true, refund: true, nextStatus: "refund_pending" });
    expect(d("awaiting_group", { groupBuyWithdrawBeforeClose: false })).toEqual({ allowed: false, reason: "withdraw_not_allowed" });
  });

  it("the cancellation window follows the policy", () => {
    expect(d("processing")).toEqual({ allowed: true, refund: true, nextStatus: "refund_pending" });
    expect(d("processing", { buyerCancelUntil: "before_processing" })).toEqual({ allowed: false, reason: "too_late" });
  });

  it("never after shipping, and never for finished/cancelled orders", () => {
    for (const status of ["shipped", "delivered", "completed"] as OrderStatus[]) expect(d(status)).toEqual({ allowed: false, reason: "too_late" });
    for (const status of ["cancelled", "refund_pending", "refunded", "expired"] as OrderStatus[]) expect(d(status)).toEqual({ allowed: false, reason: "not_cancellable" });
  });
});

describe("priceAdjustmentRefund", () => {
  it("refunds the difference per unit under final_tier_for_all", () => {
    expect(priceAdjustmentRefund({ paidUnitPriceToman: 1_700_000, finalUnitPriceToman: 1_500_000, quantity: 3, rule: "final_tier_for_all" })).toBe(600_000);
  });
  it("is zero under price_at_join, when equal, or when the final price is higher", () => {
    expect(priceAdjustmentRefund({ paidUnitPriceToman: 1_700_000, finalUnitPriceToman: 1_500_000, quantity: 3, rule: "price_at_join" })).toBe(0);
    expect(priceAdjustmentRefund({ paidUnitPriceToman: 1_500_000, finalUnitPriceToman: 1_500_000, quantity: 3, rule: "final_tier_for_all" })).toBe(0);
    expect(priceAdjustmentRefund({ paidUnitPriceToman: 1_400_000, finalUnitPriceToman: 1_500_000, quantity: 3, rule: "final_tier_for_all" })).toBe(0);
  });
});

describe("planGroupSettlement", () => {
  const tiers = [
    { minQuantity: 1, unitPriceToman: 1_700_000 },
    { minQuantity: 20, unitPriceToman: 1_600_000 },
    { minQuantity: 40, unitPriceToman: 1_500_000 },
  ];
  const order = (id: string, over: Partial<SettlementOrder> = {}): SettlementOrder => ({
    id,
    status: "awaiting_group",
    quantity: 10,
    unitPriceToman: 1_700_000,
    paymentId: `pay-${id}`,
    paidAmountToman: 17_080_000,
    ...over,
  });

  it("success: releases paid orders and refunds the tier difference (final_tier_for_all)", () => {
    const plan = planGroupSettlement({
      outcome: "closed_successful",
      orders: [order("a"), order("b"), order("c"), order("d")], // 40 units confirmed -> final tier 1,500,000
      tiers,
      policy,
    });
    expect(plan.finalUnitPriceToman).toBe(1_500_000);
    expect(plan.transitions.map((t) => t.to)).toEqual(["paid", "paid", "paid", "paid"]);
    expect(plan.refunds).toHaveLength(4);
    expect(plan.refunds[0]).toEqual({ orderId: "a", paymentId: "pay-a", amountToman: 2_000_000, reason: "price_adjustment" });
  });

  it("success with price_at_join: no refunds", () => {
    const plan = planGroupSettlement({
      outcome: "closed_successful",
      orders: [order("a"), order("b"), order("c"), order("d")],
      tiers,
      policy: { ...policy, groupBuyPriceRule: "price_at_join" },
    });
    expect(plan.refunds).toEqual([]);
    expect(plan.transitions.every((t) => t.to === "paid")).toBe(true);
  });

  it("failure: every paid order is refunded in full, unpaid ones expire", () => {
    const plan = planGroupSettlement({
      outcome: "expired_failed",
      orders: [order("a"), order("b", { status: "pending_payment", paymentId: null, paidAmountToman: 0 })],
      tiers,
      policy,
    });
    expect(plan.transitions).toEqual([
      { orderId: "a", to: "refund_pending" },
      { orderId: "b", to: "expired" },
    ]);
    expect(plan.refunds).toEqual([{ orderId: "a", paymentId: "pay-a", amountToman: 17_080_000, reason: "group_failed" }]);
  });

  it("is idempotent: orders already settled are not touched again", () => {
    const plan = planGroupSettlement({
      outcome: "closed_successful",
      orders: [order("a", { status: "paid" }), order("b", { status: "refunded" }), order("c", { status: "completed" })],
      tiers,
      policy,
    });
    expect(plan.transitions).toEqual([]);
    expect(plan.refunds).toEqual([]);
  });

  it("never refunds more than was paid", () => {
    const plan = planGroupSettlement({
      outcome: "closed_successful",
      orders: [order("a", { quantity: 1, paidAmountToman: 1_780_000 }), ...Array.from({ length: 4 }, (_, i) => order(`x${i}`))],
      tiers,
      policy,
    });
    const a = plan.refunds.find((r) => r.orderId === "a");
    expect(a?.amountToman).toBe(200_000);
    expect((a?.amountToman ?? 0) <= 1_780_000).toBe(true);
  });
});

describe("refunds, fulfillment, timing", () => {
  it("refundableAmount never goes below zero", () => {
    expect(refundableAmount({ paidToman: 100, alreadyRefundedOrPendingToman: 40 })).toBe(60);
    expect(refundableAmount({ paidToman: 100, alreadyRefundedOrPendingToman: 100 })).toBe(0);
    expect(refundableAmount({ paidToman: 100, alreadyRefundedOrPendingToman: 150 })).toBe(0);
  });

  it("fulfillment actions only work from the right status", () => {
    expect(nextStatusFor("start_processing", "paid")).toBe("processing");
    expect(nextStatusFor("ship", "processing")).toBe("shipped");
    expect(nextStatusFor("confirm_delivery", "shipped")).toBe("delivered");
    expect(nextStatusFor("ship", "paid")).toBeNull();
    expect(nextStatusFor("start_processing", "awaiting_group")).toBeNull(); // cannot ship before the group closes
    expect(nextStatusFor("confirm_delivery", "processing")).toBeNull();
    expect(nextStatusFor("ship", "refund_pending")).toBeNull();
  });

  it("delivered orders complete after the grace period", () => {
    const delivered = new Date("2026-11-01T00:00:00Z");
    const day = 24 * 3600 * 1000;
    expect(isReadyToComplete({ status: "delivered", deliveredAt: delivered }, policy, new Date(delivered.getTime()))).toBe(true);
    const graced = { ...policy, completionGraceDays: 3 };
    expect(isReadyToComplete({ status: "delivered", deliveredAt: delivered }, graced, new Date(delivered.getTime() + 2 * day))).toBe(false);
    expect(isReadyToComplete({ status: "delivered", deliveredAt: delivered }, graced, new Date(delivered.getTime() + 3 * day))).toBe(true);
    expect(isReadyToComplete({ status: "shipped", deliveredAt: null }, policy, new Date())).toBe(false);
  });

  it("detects an ended payment window only for unpaid orders", () => {
    const now = new Date("2026-11-10T10:00:00Z");
    expect(isPaymentWindowOver({ status: "pending_payment", paymentExpiresAt: new Date("2026-11-10T09:59:00Z") }, now)).toBe(true);
    expect(isPaymentWindowOver({ status: "pending_payment", paymentExpiresAt: new Date("2026-11-10T10:30:00Z") }, now)).toBe(false);
    expect(isPaymentWindowOver({ status: "paid", paymentExpiresAt: new Date("2026-11-10T09:00:00Z") }, now)).toBe(false);
  });
});
