/**
 * Payment verification rules. The key principle: an order is NEVER marked paid because of a
 * browser redirect or because "the client says so". It is marked paid only when
 *   1. the webhook signature is valid,
 *   2. the references, amount and currency match OUR records,
 *   3. the provider confirms the result server-to-server, and
 *   4. the order can still accept the payment.
 * Everything below is pure and idempotent.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { OrderStatus, OrderType } from "./order";

export function signWebhookBody(secret: string, rawBody: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

/** Constant-time check of the provider's HMAC-SHA256 signature over the RAW request body. */
export function verifyWebhookSignature(secret: string, rawBody: string, signature: string | null | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(signWebhookBody(secret, rawBody), "hex");
  const given = Buffer.from(signature.trim().toLowerCase(), "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export interface PaymentEvent {
  eventId: string;
  paymentId: string;
  providerRef: string;
  status: "succeeded" | "failed";
  amountToman: number;
  currency: string;
}

export interface ProviderVerification {
  status: "succeeded" | "failed" | "pending" | "unknown";
  amountToman: number;
  currency: string;
}

export interface PaymentRecord {
  id: string;
  providerRef: string | null;
  amountToman: number;
  currency: string;
  status: "initiated" | "verified" | "failed" | "cancelled" | "duplicate";
}

export type RejectReason = "reference_mismatch" | "amount_mismatch" | "currency_mismatch" | "verification_mismatch";

export type PaymentDecision =
  | { kind: "ignore"; reason: "already_processed" | "verification_pending" }
  | { kind: "reject"; reason: RejectReason }
  | { kind: "mark_failed" }
  | { kind: "mark_verified"; orderNext: "awaiting_group" | "paid" }
  | { kind: "verified_unpayable"; refundReason: "late_payment" | "duplicate_payment" };

/**
 * Decide what a provider event means. Called twice by the application: once as a quick pre-check and
 * again INSIDE the database transaction with the locked, fresh rows, so concurrent duplicates cannot
 * both succeed.
 */
export function decidePaymentEvent(input: {
  event: PaymentEvent;
  payment: PaymentRecord;
  order: { status: OrderStatus; type: OrderType };
  /** Another payment of the same order is already verified. */
  orderHasOtherVerifiedPayment: boolean;
  /** For group buys: the group still accepts payments (not closed / failed / cancelled). */
  groupOpen: boolean;
  verification: ProviderVerification | null;
}): PaymentDecision {
  const { event, payment, order, verification } = input;

  // Idempotency: a verified payment is never processed again.
  if (payment.status === "verified" || payment.status === "duplicate") return { kind: "ignore", reason: "already_processed" };

  if (event.paymentId !== payment.id || (payment.providerRef !== null && payment.providerRef !== event.providerRef)) {
    return { kind: "reject", reason: "reference_mismatch" };
  }
  if (event.currency !== payment.currency) return { kind: "reject", reason: "currency_mismatch" };
  if (event.amountToman !== payment.amountToman) return { kind: "reject", reason: "amount_mismatch" };

  // Server-to-server verification is the source of truth, not the webhook body.
  if (verification === null || verification.status === "pending" || verification.status === "unknown") {
    return event.status === "failed" && verification !== null && verification.status === "unknown"
      ? { kind: "mark_failed" }
      : { kind: "ignore", reason: "verification_pending" };
  }
  if (verification.status === "failed") return { kind: "mark_failed" };

  // The provider says "succeeded": amount and currency must match what we asked for.
  if (verification.currency !== payment.currency) return { kind: "reject", reason: "currency_mismatch" };
  if (verification.amountToman !== payment.amountToman) return { kind: "reject", reason: "verification_mismatch" };

  if (input.orderHasOtherVerifiedPayment) return { kind: "verified_unpayable", refundReason: "duplicate_payment" };
  if (order.status !== "pending_payment") return { kind: "verified_unpayable", refundReason: "late_payment" };
  if (order.type === "group_buy" && !input.groupOpen) return { kind: "verified_unpayable", refundReason: "late_payment" };

  return { kind: "mark_verified", orderNext: order.type === "group_buy" ? "awaiting_group" : "paid" };
}
