import { describe, expect, it } from "vitest";
import {
  decidePaymentEvent,
  signWebhookBody,
  verifyWebhookSignature,
  type PaymentEvent,
  type PaymentRecord,
  type ProviderVerification,
} from "./payment";

const SECRET = "w".repeat(40);

describe("webhook signature", () => {
  const body = JSON.stringify({ eventId: "e1", status: "succeeded" });

  it("accepts the correct signature and rejects everything else", () => {
    const sig = signWebhookBody(SECRET, body);
    expect(verifyWebhookSignature(SECRET, body, sig)).toBe(true);
    expect(verifyWebhookSignature(SECRET, body, sig.toUpperCase())).toBe(true);
    expect(verifyWebhookSignature(SECRET, body + " ", sig)).toBe(false); // tampered body
    expect(verifyWebhookSignature("x".repeat(40), body, sig)).toBe(false); // wrong secret
    expect(verifyWebhookSignature(SECRET, body, "deadbeef")).toBe(false);
    expect(verifyWebhookSignature(SECRET, body, "not-hex")).toBe(false);
    expect(verifyWebhookSignature(SECRET, body, "")).toBe(false);
    expect(verifyWebhookSignature(SECRET, body, null)).toBe(false);
    expect(verifyWebhookSignature(SECRET, body, undefined)).toBe(false);
  });

  it("fails closed without a configured secret", () => {
    expect(verifyWebhookSignature("", body, signWebhookBody("", body))).toBe(false);
  });
});

describe("decidePaymentEvent", () => {
  const payment: PaymentRecord = { id: "p1", providerRef: "ref1", amountToman: 5_000_000, currency: "IRT", status: "initiated" };
  const event: PaymentEvent = { eventId: "e1", paymentId: "p1", providerRef: "ref1", status: "succeeded", amountToman: 5_000_000, currency: "IRT" };
  const ok: ProviderVerification = { status: "succeeded", amountToman: 5_000_000, currency: "IRT" };
  // Typed with the REAL input contract of decidePaymentEvent, so every fixture value is checked against the domain
  // types (OrderStatus, OrderType, ...) and no type assertion is needed.
  type DecideInput = Parameters<typeof decidePaymentEvent>[0];
  const base: DecideInput = {
    event,
    payment,
    order: { status: "pending_payment", type: "rfq" },
    orderHasOtherVerifiedPayment: false,
    groupOpen: true,
    verification: ok,
  };
  const decide = (patch: Partial<DecideInput> = {}) => decidePaymentEvent({ ...base, ...patch });

  it("a verified success marks the rfq order paid", () => {
    expect(decide()).toEqual({ kind: "mark_verified", orderNext: "paid" });
  });

  it("a group-buy success waits for the group deadline (awaiting_group)", () => {
    expect(decide({ order: { status: "pending_payment", type: "group_buy" } })).toEqual({ kind: "mark_verified", orderNext: "awaiting_group" });
  });

  it("is idempotent: an already verified payment is never processed again", () => {
    expect(decide({ payment: { ...payment, status: "verified" } })).toEqual({ kind: "ignore", reason: "already_processed" });
    expect(decide({ payment: { ...payment, status: "duplicate" } })).toEqual({ kind: "ignore", reason: "already_processed" });
  });

  it("never trusts the webhook alone: no provider confirmation means no payment", () => {
    expect(decide({ verification: null })).toEqual({ kind: "ignore", reason: "verification_pending" });
    expect(decide({ verification: { ...ok, status: "pending" } })).toEqual({ kind: "ignore", reason: "verification_pending" });
    expect(decide({ verification: { ...ok, status: "unknown" } })).toEqual({ kind: "ignore", reason: "verification_pending" });
  });

  it("a webhook that LIES about success is overruled by the provider's answer", () => {
    expect(decide({ verification: { ...ok, status: "failed" } })).toEqual({ kind: "mark_failed" });
  });

  it("rejects wrong references, amounts and currencies (webhook side)", () => {
    expect(decide({ event: { ...event, paymentId: "other" } })).toEqual({ kind: "reject", reason: "reference_mismatch" });
    expect(decide({ event: { ...event, providerRef: "other" } })).toEqual({ kind: "reject", reason: "reference_mismatch" });
    expect(decide({ event: { ...event, amountToman: 1 } })).toEqual({ kind: "reject", reason: "amount_mismatch" });
    expect(decide({ event: { ...event, currency: "USD" } })).toEqual({ kind: "reject", reason: "currency_mismatch" });
  });

  it("rejects when the PROVIDER's confirmed amount or currency differ from ours", () => {
    expect(decide({ verification: { ...ok, amountToman: 4_999_999 } })).toEqual({ kind: "reject", reason: "verification_mismatch" });
    expect(decide({ verification: { ...ok, currency: "USD" } })).toEqual({ kind: "reject", reason: "currency_mismatch" });
  });

  it("a payment arriving for an order that can no longer accept it is verified but refunded", () => {
    for (const status of ["cancelled", "expired", "refunded", "paid", "awaiting_group"] as const) {
      expect(decide({ order: { status, type: "rfq" } })).toEqual({ kind: "verified_unpayable", refundReason: "late_payment" });
    }
    expect(decide({ order: { status: "pending_payment", type: "group_buy" }, groupOpen: false })).toEqual({
      kind: "verified_unpayable",
      refundReason: "late_payment",
    });
  });

  it("a second successful payment on an already paid order is a duplicate (refund, no double order)", () => {
    expect(decide({ orderHasOtherVerifiedPayment: true })).toEqual({ kind: "verified_unpayable", refundReason: "duplicate_payment" });
  });

  it("a failure event with a failed provider status marks the payment failed; a failed payment can still be upgraded", () => {
    expect(decide({ event: { ...event, status: "failed" }, verification: { ...ok, status: "failed" } })).toEqual({ kind: "mark_failed" });
    expect(decide({ payment: { ...payment, status: "failed" } })).toEqual({ kind: "mark_verified", orderNext: "paid" });
  });

  it("works when the provider reference was not stored yet", () => {
    expect(decide({ payment: { ...payment, providerRef: null } })).toEqual({ kind: "mark_verified", orderNext: "paid" });
  });
});
