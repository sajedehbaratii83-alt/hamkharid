import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { z } from "zod";
import { signWebhookBody, type PaymentEvent, type ProviderVerification } from "../domain/payment";
import type { CreatePaymentInput, CreatePaymentResult, PaymentProvider, RefundInput, RefundResult } from "./provider";

type Sql = postgres.Sql;

/**
 * SANDBOX ONLY. A fake gateway backed by the `test_gateway_transactions` table so the whole payment
 * flow (redirect, signed webhook, server-side verification, refunds) can be exercised in development.
 * It moves NO real money. The app refuses to create it in production (see payments/config.ts).
 */
export class TestPaymentProvider implements PaymentProvider {
  readonly name = "test";
  readonly testOnly = true;

  constructor(
    private readonly sql: Sql,
    private readonly appUrl: string,
  ) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const ref = randomUUID();
    await this.sql`
      INSERT INTO test_gateway_transactions (ref, payment_id, amount_toman) VALUES (${ref}, ${input.paymentId}, ${input.amountToman})`;
    return { providerRef: ref, redirectUrl: `${this.appUrl.replace(/\/$/, "")}/dev/pay/${ref}` };
  }

  async verifyPayment(providerRef: string): Promise<ProviderVerification> {
    const rows = await this.sql<{ status: "created" | "succeeded" | "failed"; amount_toman: number; currency: string }[]>`
      SELECT status, amount_toman, currency FROM test_gateway_transactions WHERE ref = ${providerRef}`;
    const row = rows[0];
    if (!row) return { status: "unknown", amountToman: 0, currency: "IRT" };
    return {
      status: row.status === "created" ? "pending" : row.status,
      amountToman: row.amount_toman,
      currency: row.currency,
    };
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    // Idempotent by refundId (primary key): a retry returns the same success.
    const done = await this.sql`
      INSERT INTO test_gateway_refunds (refund_id, ref, amount_toman)
      SELECT ${input.refundId}, t.ref, ${input.amountToman}
      FROM test_gateway_transactions t
      WHERE t.ref = ${input.providerRef} AND t.status = 'succeeded'
        AND t.amount_toman >= ${input.amountToman} + COALESCE((SELECT SUM(r.amount_toman) FROM test_gateway_refunds r WHERE r.ref = t.ref), 0)
      ON CONFLICT (refund_id) DO NOTHING
      RETURNING refund_id`;
    if (done.length > 0) return { status: "succeeded", providerRefundRef: input.refundId };

    const existing = await this.sql`SELECT 1 FROM test_gateway_refunds WHERE refund_id = ${input.refundId}`;
    return existing.length > 0
      ? { status: "succeeded", providerRefundRef: input.refundId }
      : { status: "failed", reason: "refund_exceeds_payment_or_payment_not_successful" };
  }

  /** Dev gateway page action: set the result and return the SIGNED webhook the "gateway" would send. */
  async simulateResult(ref: string, result: "succeeded" | "failed", secret: string): Promise<{ rawBody: string; signature: string } | null> {
    const rows = await this.sql<{ payment_id: string; amount_toman: number; currency: string }[]>`
      UPDATE test_gateway_transactions SET status = ${result}
      WHERE ref = ${ref} AND status = 'created'
      RETURNING payment_id, amount_toman, currency`;
    const row = rows[0];
    if (!row) return null;
    const event: PaymentEvent = {
      eventId: `evt_${randomUUID()}`,
      paymentId: row.payment_id,
      providerRef: ref,
      status: result,
      amountToman: row.amount_toman,
      currency: row.currency,
    };
    const rawBody = JSON.stringify(event);
    return { rawBody, signature: signWebhookBody(secret, rawBody) };
  }

  async getTransaction(ref: string) {
    const rows = await this.sql<{ payment_id: string; amount_toman: number; status: string }[]>`
      SELECT payment_id, amount_toman, status FROM test_gateway_transactions WHERE ref = ${ref}`;
    return rows[0] ?? null;
  }
}

const eventSchema = z.object({
  eventId: z.string().min(1).max(100),
  paymentId: z.string().uuid(),
  providerRef: z.string().min(1).max(100),
  status: z.enum(["succeeded", "failed"]),
  amountToman: z.number().int().min(0),
  currency: z.string().min(1).max(10),
});

/** Parse (after the signature has been verified) a webhook body into a PaymentEvent. */
export function parseWebhookBody(rawBody: string): PaymentEvent | null {
  try {
    const parsed = eventSchema.strict().safeParse(JSON.parse(rawBody));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
