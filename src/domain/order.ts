/**
 * Order rules. Pure functions only (no database, no clock, no network): callers pass what is needed,
 * so every money-affecting decision is unit-tested. Business choices come from PaymentPolicy.
 */
import { currentTier, type PriceTier } from "./group-buy";
import type { PaymentPolicy } from "./payment-policy";

export const ORDER_TYPES = ["group_buy", "rfq"] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const ORDER_STATUSES = [
  "pending_payment",
  "awaiting_group",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "completed",
  "cancelled",
  "refund_pending",
  "refunded",
  "expired",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * pending_payment -> awaiting_group (group buy, paid, waiting for the deadline) | paid (rfq) | cancelled | expired
 * awaiting_group  -> paid (group succeeded) | refund_pending (group failed / buyer withdrew)
 * paid            -> processing | refund_pending (buyer cancel)
 * processing      -> shipped | refund_pending (buyer cancel, if the policy allows)
 * shipped -> delivered -> completed        refund_pending -> refunded
 */
const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ["awaiting_group", "paid", "cancelled", "expired"],
  awaiting_group: ["paid", "refund_pending"],
  paid: ["processing", "refund_pending"],
  processing: ["shipped", "refund_pending"],
  shipped: ["delivered"],
  delivered: ["completed"],
  completed: [],
  cancelled: [],
  refund_pending: ["refunded"],
  refunded: [],
  expired: [],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isTerminalOrder(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

/** Statuses whose quantity counts as CONFIRMED toward a group threshold (money received, not cancelled). */
export const CONFIRMED_STATUSES: readonly OrderStatus[] = [
  "awaiting_group",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "completed",
];

/** Statuses that reserve capacity (unpaid orders hold a place only until their payment window ends). */
export const CAPACITY_STATUSES: readonly OrderStatus[] = ["pending_payment", ...CONFIRMED_STATUSES];

/** The seller may see the buyer's address only once the order is paid. */
export const ADDRESS_VISIBLE_TO_SELLER: readonly OrderStatus[] = ["paid", "processing", "shipped", "delivered", "completed"];

export function confirmedQuantity(orders: readonly { status: OrderStatus; quantity: number }[]): number {
  return orders.filter((o) => CONFIRMED_STATUSES.includes(o.status)).reduce((sum, o) => sum + o.quantity, 0);
}

// ---------------------------------------------------------------- amounts

export interface OrderAmounts {
  unitPriceToman: number;
  quantity: number;
  subtotalToman: number;
  shippingFeeToman: number;
  totalToman: number;
}

/** Integer arithmetic only. The total ALWAYS comes from here, never from the client. */
export function computeOrderAmounts(input: { unitPriceToman: number; quantity: number; shippingFeeToman: number }): OrderAmounts {
  const { unitPriceToman, quantity, shippingFeeToman } = input;
  for (const [name, value] of Object.entries({ unitPriceToman, quantity, shippingFeeToman })) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer`);
  }
  if (unitPriceToman < 1 || quantity < 1) throw new RangeError("price and quantity must be at least 1");
  const subtotalToman = unitPriceToman * quantity;
  const totalToman = subtotalToman + shippingFeeToman;
  if (totalToman > 2_147_483_647) throw new RangeError("total is too large");
  return { unitPriceToman, quantity, subtotalToman, shippingFeeToman, totalToman };
}

// ---------------------------------------------------------------- buyer cancellation

export type CancelDecision =
  | { allowed: true; refund: boolean; nextStatus: "cancelled" | "refund_pending" }
  | { allowed: false; reason: "not_cancellable" | "withdraw_not_allowed" | "too_late" };

/** May the buyer cancel right now, and does it trigger a (full) refund? Rules come from the policy. */
export function decideBuyerCancel(input: { status: OrderStatus; type: OrderType }, policy: PaymentPolicy): CancelDecision {
  switch (input.status) {
    case "pending_payment":
      return { allowed: true, refund: false, nextStatus: "cancelled" };
    case "awaiting_group":
      return policy.groupBuyWithdrawBeforeClose
        ? { allowed: true, refund: true, nextStatus: "refund_pending" }
        : { allowed: false, reason: "withdraw_not_allowed" };
    case "paid":
      return { allowed: true, refund: true, nextStatus: "refund_pending" };
    case "processing":
      return policy.buyerCancelUntil === "before_shipping"
        ? { allowed: true, refund: true, nextStatus: "refund_pending" }
        : { allowed: false, reason: "too_late" };
    case "shipped":
    case "delivered":
    case "completed":
      return { allowed: false, reason: "too_late" };
    default:
      return { allowed: false, reason: "not_cancellable" };
  }
}

// ---------------------------------------------------------------- group-buy price rule & settlement

/**
 * Refund owed because the group reached a cheaper tier after the buyer paid.
 * Only under the "final_tier_for_all" rule; never negative (buyers are never charged extra).
 */
export function priceAdjustmentRefund(input: {
  paidUnitPriceToman: number;
  finalUnitPriceToman: number;
  quantity: number;
  rule: PaymentPolicy["groupBuyPriceRule"];
}): number {
  if (input.rule !== "final_tier_for_all") return 0;
  const diff = input.paidUnitPriceToman - input.finalUnitPriceToman;
  return diff > 0 ? diff * input.quantity : 0;
}

export interface SettlementOrder {
  id: string;
  status: OrderStatus;
  quantity: number;
  unitPriceToman: number;
  /** The verified payment of this order (null while unpaid). */
  paymentId: string | null;
  paidAmountToman: number;
}

export type RefundReason = "buyer_cancel" | "group_failed" | "price_adjustment" | "duplicate_payment" | "late_payment" | "admin";

export interface SettlementPlan {
  outcome: "closed_successful" | "expired_failed";
  transitions: { orderId: string; to: OrderStatus }[];
  refunds: { orderId: string; paymentId: string; amountToman: number; reason: RefundReason }[];
  /** Unit price everybody pays under the "final_tier_for_all" rule (informational). */
  finalUnitPriceToman: number;
}

/**
 * What to do with the orders of a group buy whose deadline has passed.
 *  - success: paid orders become "paid" (seller can proceed); price differences are refunded per policy;
 *             unpaid orders expire.
 *  - failure: every paid order is refunded in full; unpaid orders expire.
 * Idempotent: only orders still in awaiting_group / pending_payment are touched.
 */
export function planGroupSettlement(input: {
  outcome: "closed_successful" | "expired_failed";
  orders: readonly SettlementOrder[];
  tiers: readonly PriceTier[];
  policy: PaymentPolicy;
}): SettlementPlan {
  const confirmed = confirmedQuantity(input.orders);
  const finalUnitPriceToman = currentTier(input.tiers, confirmed).unitPriceToman;
  const plan: SettlementPlan = { outcome: input.outcome, transitions: [], refunds: [], finalUnitPriceToman };

  for (const order of input.orders) {
    if (order.status === "pending_payment") {
      plan.transitions.push({ orderId: order.id, to: "expired" });
      continue;
    }
    if (order.status !== "awaiting_group") continue;

    if (input.outcome === "expired_failed") {
      plan.transitions.push({ orderId: order.id, to: "refund_pending" });
      if (order.paymentId) {
        plan.refunds.push({ orderId: order.id, paymentId: order.paymentId, amountToman: order.paidAmountToman, reason: "group_failed" });
      }
      continue;
    }

    plan.transitions.push({ orderId: order.id, to: "paid" });
    const refund = priceAdjustmentRefund({
      paidUnitPriceToman: order.unitPriceToman,
      finalUnitPriceToman,
      quantity: order.quantity,
      rule: input.policy.groupBuyPriceRule,
    });
    if (refund > 0 && order.paymentId) {
      plan.refunds.push({ orderId: order.id, paymentId: order.paymentId, amountToman: refund, reason: "price_adjustment" });
    }
  }
  return plan;
}

// ---------------------------------------------------------------- refunds

/** A refund may never exceed what was paid minus what was already refunded or is being refunded. */
export function refundableAmount(input: { paidToman: number; alreadyRefundedOrPendingToman: number }): number {
  return Math.max(0, input.paidToman - input.alreadyRefundedOrPendingToman);
}

// ---------------------------------------------------------------- fulfillment

export type FulfillmentAction = "start_processing" | "ship" | "confirm_delivery";

/** Who may do what, and from which status. Seller: start/ship. Buyer: confirm delivery. */
export function nextStatusFor(action: FulfillmentAction, status: OrderStatus): OrderStatus | null {
  const map: Record<FulfillmentAction, [OrderStatus, OrderStatus]> = {
    start_processing: ["paid", "processing"],
    ship: ["processing", "shipped"],
    confirm_delivery: ["shipped", "delivered"],
  };
  const [from, to] = map[action];
  return status === from ? to : null;
}

/** Delivered orders complete after the grace period (0 = at once). */
export function isReadyToComplete(input: { status: OrderStatus; deliveredAt: Date | null }, policy: PaymentPolicy, now: Date): boolean {
  if (input.status !== "delivered" || !input.deliveredAt) return false;
  const graceMs = policy.completionGraceDays * 24 * 3600 * 1000;
  return now.getTime() - input.deliveredAt.getTime() >= graceMs;
}

/** An unpaid order whose payment window has ended. */
export function isPaymentWindowOver(input: { status: OrderStatus; paymentExpiresAt: Date | null }, now: Date): boolean {
  return input.status === "pending_payment" && input.paymentExpiresAt !== null && now.getTime() >= input.paymentExpiresAt.getTime();
}
