import type { ProviderVerification } from "../domain/payment";

export interface CreatePaymentInput {
  paymentId: string;
  amountToman: number;
  description: string;
}

export interface CreatePaymentResult {
  /** The provider's own reference for this payment. */
  providerRef: string;
  /** Where to send the buyer to pay. */
  redirectUrl: string;
}

export interface RefundInput {
  providerRef: string;
  amountToman: number;
  /** Our refund id: sent as the idempotency key so a retry never refunds twice. */
  refundId: string;
}

export type RefundResult = { status: "succeeded"; providerRefundRef: string | null } | { status: "failed"; reason: string };

/**
 * Port every payment gateway adapter implements. The application only talks to this interface.
 * A real adapter (once the gateway/merchant is chosen) must:
 *  - verify results SERVER-TO-SERVER in verifyPayment (never trust the redirect),
 *  - make refund() idempotent by refundId,
 *  - keep secrets on the server and never log card data (none is ever received).
 */
export interface PaymentProvider {
  readonly name: string;
  /** True for fake/sandbox adapters. They must never run in production. */
  readonly testOnly: boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyPayment(providerRef: string): Promise<ProviderVerification>;
  refund(input: RefundInput): Promise<RefundResult>;
}
