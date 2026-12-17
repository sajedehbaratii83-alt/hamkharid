import "server-only";
import { createPgAuditSink } from "@/auth/pg-store";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { verifyWebhookSignature } from "@/domain/payment";
import { settleExpiredGroupBuys } from "@/marketplace/queries";
import { getPaymentsStatus, type PaymentsStatus } from "@/payments/config";
import type { PaymentProvider } from "@/payments/provider";
import { parseWebhookBody, TestPaymentProvider } from "@/payments/test-provider";
import {
  completeDeliveredOrders,
  expireUnpaidOrders,
  listGroupsNeedingSettlement,
  processPaymentEvent,
  processPendingRefunds,
  reconcilePayment,
  settleGroupBuyOrders,
} from "./payment-flow";

/** Are orders/payments available in this environment? (policy + provider + secret + approval) */
export function getPayments(): PaymentsStatus {
  return getPaymentsStatus(getEnv());
}

/** The configured provider, or null when payments are disabled. */
export function getProvider(): PaymentProvider | null {
  const status = getPayments();
  if (!status.enabled) return null;
  return new TestPaymentProvider(getDb(), getEnv().APP_URL);
}

export function getTestProvider(): TestPaymentProvider | null {
  const provider = getProvider();
  return provider instanceof TestPaymentProvider ? provider : null;
}

export interface WebhookResult {
  status: number;
  body: { ok: boolean; outcome?: string };
}

/**
 * Entry point for provider webhooks (and for the dev gateway, which calls it directly).
 * 1) signature over the RAW body, 2) strict parse, 3) idempotent processing with server-to-server verification.
 */
export async function handleWebhook(rawBody: string, signature: string | null): Promise<WebhookResult> {
  const payments = getPayments();
  if (!payments.enabled) return { status: 404, body: { ok: false } };
  if (rawBody.length > 10_000) return { status: 413, body: { ok: false } };
  if (!verifyWebhookSignature(payments.webhookSecret, rawBody, signature)) return { status: 401, body: { ok: false } };

  const event = parseWebhookBody(rawBody);
  if (!event) return { status: 400, body: { ok: false } };

  const provider = getProvider();
  if (!provider) return { status: 404, body: { ok: false } };
  try {
    const result = await processPaymentEvent(getDb(), provider, event, new Date());
    return { status: 200, body: { ok: true, outcome: result.outcome } };
  } catch (error) {
    console.error("[payments] webhook processing failed:", error instanceof Error ? error.name : "unknown");
    // 500 makes a real gateway retry later; processing is idempotent.
    return { status: 500, body: { ok: false } };
  }
}

/** Called when the buyer returns from the gateway: verifies with the provider (the redirect itself proves nothing). */
export async function reconcileForBuyer(paymentId: string, userId: string) {
  const provider = getProvider();
  if (!provider) return null;
  try {
    return await reconcilePayment(getDb(), provider, { paymentId, userId, now: new Date() });
  } catch (error) {
    console.error("[payments] reconcile failed:", error instanceof Error ? error.name : "unknown");
    return null;
  }
}

export interface MaintenanceResult {
  groupsSettled: number;
  expiredOrders: number;
  completedOrders: number;
  refunds: { attempted: number; succeeded: number; failed: number };
}

/** Daily job: settle closed groups, expire unpaid orders, complete delivered ones, send queued refunds. */
export async function runOrderMaintenance(): Promise<MaintenanceResult | { skipped: string }> {
  const payments = getPayments();
  const provider = getProvider();
  if (!payments.enabled || !provider) return { skipped: payments.enabled ? "no_provider" : payments.reason };

  const sql = getDb();
  const now = new Date();

  // Persist group statuses first (also does so for the group-buys job; idempotent), then settle their orders.
  await settleExpiredGroupBuys(sql, now);
  let groupsSettled = 0;
  for (const group of await listGroupsNeedingSettlement(sql)) {
    await settleGroupBuyOrders(sql, { groupBuyId: group.id, outcome: group.outcome, policy: payments.policy, now });
    groupsSettled++;
    await createPgAuditSink(sql)
      .record({ action: `order.group_settled.${group.outcome}`, at: now, entityType: "group_purchase", entityId: group.id })
      .catch(() => undefined);
  }

  const expiredOrders = await expireUnpaidOrders(sql, now);
  const completedOrders = await completeDeliveredOrders(sql, payments.policy, now);
  const refunds = await processPendingRefunds(sql, provider, now);
  return { groupsSettled, expiredOrders, completedOrders, refunds };
}
