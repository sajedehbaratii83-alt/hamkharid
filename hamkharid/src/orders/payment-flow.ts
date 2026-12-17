/**
 * Money-moving flows. Design rules:
 *  - An order becomes paid ONLY through processPaymentEvent: signed event -> provider confirms server-to-server ->
 *    decision re-made inside a transaction with the order and payment rows LOCKED.
 *  - Every external call (provider) happens OUTSIDE database transactions. Database first, provider second:
 *    refunds are queued as rows and sent by processPendingRefunds, which is safe to retry (idempotent by refund id).
 *  - Every state change goes through moveOrder (code state machine + SQL guard) and writes an order event.
 */
import type postgres from "postgres";
import {
  decideBuyerCancel,
  isPaymentWindowOver,
  isReadyToComplete,
  nextStatusFor,
  planGroupSettlement,
  refundableAmount,
  type OrderStatus,
  type OrderType,
  type SettlementOrder,
} from "../domain/order";
import type { PaymentPolicy } from "../domain/payment-policy";
import { decidePaymentEvent, type PaymentEvent, type PaymentDecision, type ProviderVerification } from "../domain/payment";
import type { PriceTier } from "../domain/group-buy";
import type { PaymentProvider } from "../payments/provider";
import { moveOrder, setParticipant, syncGroupStatus } from "./internal";

type Sql = postgres.Sql;
const MAX_ATTEMPTS = 5;

// ------------------------------------------------------------------ starting a payment

export type StartPaymentResult =
  | { ok: true; paymentId: string; redirectUrl: string }
  | { ok: false; code: "not_found" | "not_payable" | "window_over" | "too_many_attempts" | "provider_error" };

/** Create a payment attempt for the buyer's own unpaid order and ask the provider for a redirect URL. */
export async function createPaymentAttempt(
  sql: Sql,
  input: { orderId: string; userId: string; provider: PaymentProvider; now: Date },
): Promise<StartPaymentResult> {
  const prepared = await sql.begin(async (tx) => {
    const [order] = await tx<{ id: string; status: OrderStatus; total_toman: number; item_title: string; payment_expires_at: Date | null }[]>`
      SELECT id, status, total_toman, item_title, payment_expires_at FROM orders
      WHERE id = ${input.orderId} AND buyer_user_id = ${input.userId}
      FOR UPDATE`;
    if (!order) return { ok: false as const, code: "not_found" as const };
    if (order.status !== "pending_payment") return { ok: false as const, code: "not_payable" as const };
    if (isPaymentWindowOver({ status: order.status, paymentExpiresAt: order.payment_expires_at }, input.now)) {
      return { ok: false as const, code: "window_over" as const };
    }
    const [count] = await tx<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM payments WHERE order_id = ${input.orderId}`;
    if ((count?.n ?? 0) >= MAX_ATTEMPTS) return { ok: false as const, code: "too_many_attempts" as const };

    const [payment] = await tx<{ id: string }[]>`
      INSERT INTO payments (order_id, provider, amount_toman, currency, status, created_at, updated_at)
      VALUES (${input.orderId}, ${input.provider.name}, ${order.total_toman}, 'IRT', 'initiated', ${input.now}, ${input.now})
      RETURNING id`;
    if (!payment) throw new Error("payment insert failed");
    return { ok: true as const, paymentId: payment.id, amountToman: order.total_toman, title: order.item_title };
  });
  if (!prepared.ok) return prepared;

  // External call OUTSIDE the transaction.
  try {
    const created = await input.provider.createPayment({
      paymentId: prepared.paymentId,
      amountToman: prepared.amountToman,
      description: prepared.title,
    });
    await sql`UPDATE payments SET provider_ref = ${created.providerRef}, updated_at = ${input.now} WHERE id = ${prepared.paymentId}`;
    return { ok: true, paymentId: prepared.paymentId, redirectUrl: created.redirectUrl };
  } catch {
    await sql`
      UPDATE payments SET status = 'failed', failure_reason = 'provider_error', updated_at = ${input.now}
      WHERE id = ${prepared.paymentId} AND status = 'initiated'`;
    return { ok: false, code: "provider_error" };
  }
}

// ------------------------------------------------------------------ provider events (webhook / reconcile)

export interface PaymentEventOutcome {
  outcome: string;
  decision: PaymentDecision["kind"] | null;
}

/**
 * Process ONE provider event. The caller has already verified the webhook signature and parsed the body.
 * Idempotent at two levels: (1) the event id is stored once (duplicates are no-ops), (2) the decision is
 * made again under row locks, and a verified payment is never processed twice.
 */
export async function processPaymentEvent(
  sql: Sql,
  provider: PaymentProvider,
  event: PaymentEvent,
  now: Date,
): Promise<PaymentEventOutcome> {
  const inserted = await sql<{ id: string }[]>`
    INSERT INTO payment_events (provider, event_id, received_at) VALUES (${provider.name}, ${event.eventId}, ${now})
    ON CONFLICT (provider, event_id) DO NOTHING
    RETURNING id`;
  const eventRow = inserted[0];
  if (!eventRow) return { outcome: "duplicate_event", decision: null };

  const finish = async (outcome: string, paymentId: string | null, decision: PaymentDecision["kind"] | null): Promise<PaymentEventOutcome> => {
    await sql`UPDATE payment_events SET outcome = ${outcome}, payment_id = ${paymentId} WHERE id = ${eventRow.id}`;
    return { outcome, decision };
  };

  const [known] = await sql<{ id: string; provider_ref: string | null }[]>`SELECT id, provider_ref FROM payments WHERE id = ${event.paymentId}`;
  if (!known) return finish("unknown_payment", null, null);

  // Server-to-server confirmation (network, outside any transaction).
  let verification: ProviderVerification | null = null;
  if (known.provider_ref) {
    try {
      verification = await provider.verifyPayment(known.provider_ref);
    } catch {
      verification = null;
    }
  }

  const result = await sql.begin(async (tx) => {
    const [row] = await tx<
      {
        order_id: string;
        order_status: OrderStatus;
        type: OrderType;
        group_purchase_id: string | null;
        request_id: string | null;
        offer_id: string | null;
        buyer_user_id: string;
        quantity: number;
        provider_ref: string | null;
        amount_toman: number;
        currency: string;
        payment_status: "initiated" | "verified" | "failed" | "cancelled" | "duplicate";
      }[]
    >`
      SELECT o.id AS order_id, o.status AS order_status, o.type, o.group_purchase_id, o.request_id, o.offer_id,
             o.buyer_user_id, o.quantity, p.provider_ref, p.amount_toman, p.currency, p.status AS payment_status
      FROM payments p JOIN orders o ON o.id = p.order_id
      WHERE p.id = ${event.paymentId}
      FOR UPDATE OF o, p`;
    if (!row) return { outcome: "unknown_payment", decision: null as PaymentDecision["kind"] | null };

    const [other] = await tx<{ other: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM payments WHERE order_id = ${row.order_id} AND status = 'verified' AND id <> ${event.paymentId}) AS other`;
    let groupOpen = true;
    if (row.group_purchase_id) {
      const [g] = await tx<{ open: boolean }[]>`
        SELECT (gp.status IN ('active', 'threshold_reached') AND gp.starts_at <= ${now} AND gp.ends_at > ${now}) AS open
        FROM group_purchases gp WHERE gp.id = ${row.group_purchase_id}`;
      groupOpen = g?.open ?? false;
    }

    const decision = decidePaymentEvent({
      event,
      payment: { id: event.paymentId, providerRef: row.provider_ref, amountToman: row.amount_toman, currency: row.currency, status: row.payment_status },
      order: { status: row.order_status, type: row.type },
      orderHasOtherVerifiedPayment: other?.other ?? false,
      groupOpen,
      verification,
    });

    switch (decision.kind) {
      case "ignore":
        return { outcome: `ignored:${decision.reason}`, decision: decision.kind };
      case "reject":
        return { outcome: `rejected:${decision.reason}`, decision: decision.kind };
      case "mark_failed":
        await tx`
          UPDATE payments SET status = 'failed', failure_reason = 'provider_reported_failure', updated_at = ${now}
          WHERE id = ${event.paymentId} AND status IN ('initiated', 'failed')`;
        return { outcome: "payment_failed", decision: decision.kind };
      case "mark_verified": {
        await tx`
          UPDATE payments SET status = 'verified', verified_at = ${now}, failure_reason = NULL, updated_at = ${now}
          WHERE id = ${event.paymentId}`;
        await moveOrder(tx, {
          orderId: row.order_id,
          from: "pending_payment",
          to: decision.orderNext,
          now,
          actorUserId: null,
          actorRole: "system",
          note: "payment_verified",
        });
        if (row.group_purchase_id) {
          await setParticipant(tx, { groupBuyId: row.group_purchase_id, userId: row.buyer_user_id, quantity: row.quantity, status: "confirmed", now });
          await syncGroupStatus(tx, row.group_purchase_id, now);
        }
        if (row.request_id && row.offer_id) {
          await tx`UPDATE buyer_requests SET status = 'converted_to_order', updated_at = ${now} WHERE id = ${row.request_id} AND status = 'offer_selected'`;
          await tx`UPDATE seller_offers SET status = 'accepted', updated_at = ${now} WHERE id = ${row.offer_id} AND status = 'selected'`;
        }
        return { outcome: "payment_verified", decision: decision.kind };
      }
      case "verified_unpayable": {
        // Money arrived but the order cannot use it: keep the record and queue a FULL refund.
        await tx`
          UPDATE payments SET status = ${decision.refundReason === "duplicate_payment" ? "duplicate" : "verified"},
                 verified_at = ${now}, updated_at = ${now}
          WHERE id = ${event.paymentId}`;
        await tx`
          INSERT INTO refunds (order_id, payment_id, amount_toman, reason, created_at, updated_at)
          VALUES (${row.order_id}, ${event.paymentId}, ${row.amount_toman}, ${decision.refundReason}, ${now}, ${now})
          ON CONFLICT (payment_id, reason) DO NOTHING`;
        return { outcome: `refund_queued:${decision.refundReason}`, decision: decision.kind };
      }
    }
  });

  return finish(result.outcome, event.paymentId, result.decision);
}

/**
 * Ask the provider about a payment and process the answer through the SAME decision path as a webhook.
 * Used when the buyer returns from the gateway (the redirect itself is never trusted) and by the cron job.
 * If `userId` is given, only that buyer's payments can be reconciled.
 */
export async function reconcilePayment(
  sql: Sql,
  provider: PaymentProvider,
  input: { paymentId: string; userId: string | null; now: Date },
): Promise<PaymentEventOutcome | { outcome: "not_found" | "still_pending"; decision: null }> {
  const [payment] = await sql<{ id: string; provider_ref: string | null }[]>`
    SELECT p.id, p.provider_ref FROM payments p JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${input.paymentId} ${input.userId ? sql`AND o.buyer_user_id = ${input.userId}` : sql``}`;
  if (!payment || !payment.provider_ref) return { outcome: "not_found", decision: null };

  const verification = await provider.verifyPayment(payment.provider_ref);
  if (verification.status === "pending" || verification.status === "unknown") return { outcome: "still_pending", decision: null };

  return processPaymentEvent(
    sql,
    provider,
    {
      eventId: `reconcile:${payment.id}:${verification.status}`,
      paymentId: payment.id,
      providerRef: payment.provider_ref,
      status: verification.status === "succeeded" ? "succeeded" : "failed",
      amountToman: verification.amountToman,
      currency: verification.currency,
    },
    input.now,
  );
}

// ------------------------------------------------------------------ buyer cancellation

export type CancelResult =
  | { ok: true; refund: boolean }
  | { ok: false; code: "not_found" | "not_cancellable" | "withdraw_not_allowed" | "too_late" };

export async function cancelOrderByBuyer(
  sql: Sql,
  input: { orderId: string; userId: string; policy: PaymentPolicy; now: Date },
): Promise<CancelResult> {
  return sql.begin(async (tx) => {
    const [order] = await tx<{ id: string; status: OrderStatus; type: OrderType; group_purchase_id: string | null; quantity: number }[]>`
      SELECT id, status, type, group_purchase_id, quantity FROM orders
      WHERE id = ${input.orderId} AND buyer_user_id = ${input.userId}
      FOR UPDATE`;
    if (!order) return { ok: false as const, code: "not_found" as const };

    const decision = decideBuyerCancel({ status: order.status, type: order.type }, input.policy);
    if (!decision.allowed) return { ok: false as const, code: decision.reason };

    if (decision.nextStatus === "cancelled") {
      await moveOrder(tx, { orderId: order.id, from: "pending_payment", to: "cancelled", now: input.now, actorUserId: input.userId, actorRole: "buyer", cancelledBy: "buyer", cancelReason: "buyer_cancel" });
      // A payment that still succeeds later is detected as "late" and refunded.
      await tx`UPDATE payments SET status = 'cancelled', updated_at = ${input.now} WHERE order_id = ${order.id} AND status = 'initiated'`;
      return { ok: true as const, refund: false };
    }

    const [payment] = await tx<{ id: string; amount_toman: number }[]>`
      SELECT id, amount_toman FROM payments WHERE order_id = ${order.id} AND status = 'verified'`;
    if (!payment) throw new Error("Paid order without a verified payment");
    const [already] = await tx<{ total: number }[]>`
      SELECT COALESCE(SUM(amount_toman), 0)::int AS total FROM refunds WHERE payment_id = ${payment.id} AND status <> 'failed'`;
    const amount = refundableAmount({ paidToman: payment.amount_toman, alreadyRefundedOrPendingToman: already?.total ?? 0 });
    if (amount > 0) {
      await tx`
        INSERT INTO refunds (order_id, payment_id, amount_toman, reason, created_at, updated_at)
        VALUES (${order.id}, ${payment.id}, ${amount}, 'buyer_cancel', ${input.now}, ${input.now})
        ON CONFLICT (payment_id, reason) DO NOTHING`;
    }
    await moveOrder(tx, { orderId: order.id, from: order.status, to: "refund_pending", now: input.now, actorUserId: input.userId, actorRole: "buyer", cancelledBy: "buyer", cancelReason: "buyer_cancel" });

    if (order.group_purchase_id) {
      await setParticipant(tx, { groupBuyId: order.group_purchase_id, userId: input.userId, quantity: order.quantity, status: "withdrawn", now: input.now });
      await syncGroupStatus(tx, order.group_purchase_id, input.now);
    }
    return { ok: true as const, refund: true };
  });
}

// ------------------------------------------------------------------ refunds (queue -> provider)

/**
 * Send queued refunds to the provider. Safe to run repeatedly and concurrently: refunds are idempotent by
 * id at the provider, and a refund is retried up to MAX_ATTEMPTS times before it is marked failed for manual care.
 */
export async function processPendingRefunds(
  sql: Sql,
  provider: PaymentProvider,
  now: Date,
  batch = 20,
): Promise<{ attempted: number; succeeded: number; failed: number }> {
  const picked = await sql<{ id: string; order_id: string; payment_id: string; amount_toman: number; attempts: number; provider_ref: string | null }[]>`
    WITH picked AS (
      SELECT id FROM refunds WHERE status = 'pending' AND attempts < ${MAX_ATTEMPTS}
      ORDER BY created_at LIMIT ${batch} FOR UPDATE SKIP LOCKED
    )
    UPDATE refunds r SET attempts = r.attempts + 1, updated_at = ${now}
    FROM picked, payments p
    WHERE r.id = picked.id AND p.id = r.payment_id
    RETURNING r.id, r.order_id, r.payment_id, r.amount_toman, r.attempts, p.provider_ref`;

  let succeeded = 0;
  let failed = 0;
  for (const refund of picked) {
    let result: Awaited<ReturnType<PaymentProvider["refund"]>>;
    try {
      result = refund.provider_ref
        ? await provider.refund({ providerRef: refund.provider_ref, amountToman: refund.amount_toman, refundId: refund.id })
        : { status: "failed", reason: "no_provider_reference" };
    } catch {
      result = { status: "failed", reason: "provider_error" };
    }

    if (result.status === "succeeded") {
      succeeded++;
      await sql.begin(async (tx) => {
        const done = await tx`
          UPDATE refunds SET status = 'succeeded', provider_ref = ${result.status === "succeeded" ? result.providerRefundRef : null}, failure_reason = NULL, updated_at = ${now}
          WHERE id = ${refund.id} AND status = 'pending' RETURNING id`;
        if (done.length === 0) return;
        // When the LAST full refund of a cancelled/failed order is done, the order is finally "refunded".
        const [open] = await tx<{ n: number }[]>`
          SELECT COUNT(*)::int AS n FROM refunds
          WHERE order_id = ${refund.order_id} AND status <> 'succeeded' AND reason IN ('buyer_cancel', 'group_failed')`;
        if ((open?.n ?? 0) === 0) {
          await moveOrder(tx, { orderId: refund.order_id, from: "refund_pending", to: "refunded", now, actorUserId: null, actorRole: "system", note: "refund_completed" }).catch(() => false);
        }
      });
    } else {
      failed++;
      const permanent = refund.attempts >= MAX_ATTEMPTS;
      await sql`
        UPDATE refunds SET status = ${permanent ? "failed" : "pending"}, failure_reason = ${result.reason}, updated_at = ${now}
        WHERE id = ${refund.id} AND status = 'pending'`;
    }
  }
  return { attempted: picked.length, succeeded, failed };
}

// ------------------------------------------------------------------ fulfillment

export type FulfillResult = { ok: true } | { ok: false; code: "not_found" | "wrong_status" };

/** Seller accepts a PAID order and starts preparing it. Scoped by seller profile. */
export async function sellerStartProcessing(sql: Sql, input: { orderId: string; sellerProfileId: string; actorUserId: string; now: Date }): Promise<FulfillResult> {
  return sql.begin(async (tx) => {
    const [o] = await tx<{ status: OrderStatus }[]>`
      SELECT status FROM orders WHERE id = ${input.orderId} AND seller_profile_id = ${input.sellerProfileId} AND paid_at IS NOT NULL FOR UPDATE`;
    if (!o) return { ok: false as const, code: "not_found" as const };
    const next = nextStatusFor("start_processing", o.status);
    if (!next) return { ok: false as const, code: "wrong_status" as const };
    await moveOrder(tx, { orderId: input.orderId, from: o.status, to: next, now: input.now, actorUserId: input.actorUserId, actorRole: "seller" });
    return { ok: true as const };
  });
}

export async function sellerShip(
  sql: Sql,
  input: { orderId: string; sellerProfileId: string; actorUserId: string; carrier: string; trackingCode: string; note: string | null; now: Date },
): Promise<FulfillResult> {
  return sql.begin(async (tx) => {
    const [o] = await tx<{ status: OrderStatus }[]>`
      SELECT status FROM orders WHERE id = ${input.orderId} AND seller_profile_id = ${input.sellerProfileId} AND paid_at IS NOT NULL FOR UPDATE`;
    if (!o) return { ok: false as const, code: "not_found" as const };
    const next = nextStatusFor("ship", o.status);
    if (!next) return { ok: false as const, code: "wrong_status" as const };
    await tx`
      INSERT INTO shipments (order_id, carrier, tracking_code, note, shipped_at)
      VALUES (${input.orderId}, ${input.carrier}, ${input.trackingCode}, ${input.note}, ${input.now})`;
    await moveOrder(tx, { orderId: input.orderId, from: o.status, to: next, now: input.now, actorUserId: input.actorUserId, actorRole: "seller", note: input.trackingCode });
    return { ok: true as const };
  });
}

/** The BUYER confirms they received the goods. Scoped by buyer. */
export async function buyerConfirmDelivery(sql: Sql, input: { orderId: string; userId: string; now: Date }): Promise<FulfillResult> {
  return sql.begin(async (tx) => {
    const [o] = await tx<{ status: OrderStatus }[]>`
      SELECT status FROM orders WHERE id = ${input.orderId} AND buyer_user_id = ${input.userId} FOR UPDATE`;
    if (!o) return { ok: false as const, code: "not_found" as const };
    const next = nextStatusFor("confirm_delivery", o.status);
    if (!next) return { ok: false as const, code: "wrong_status" as const };
    await moveOrder(tx, { orderId: input.orderId, from: o.status, to: next, now: input.now, actorUserId: input.userId, actorRole: "buyer" });
    await tx`UPDATE shipments SET delivered_at = ${input.now} WHERE order_id = ${input.orderId}`;
    return { ok: true as const };
  });
}

// ------------------------------------------------------------------ scheduled maintenance

/** Unpaid orders whose payment window ended become "expired". Late payments are refunded by processPaymentEvent. */
export async function expireUnpaidOrders(sql: Sql, now: Date): Promise<number> {
  const due = await sql<{ id: string }[]>`
    SELECT id FROM orders WHERE status = 'pending_payment' AND payment_expires_at <= ${now} ORDER BY payment_expires_at LIMIT 200`;
  let count = 0;
  for (const { id } of due) {
    const moved = await sql.begin(async (tx) => {
      const [o] = await tx<{ status: OrderStatus }[]>`SELECT status FROM orders WHERE id = ${id} FOR UPDATE`;
      if (!o || o.status !== "pending_payment") return false;
      const ok = await moveOrder(tx, { orderId: id, from: "pending_payment", to: "expired", now, actorUserId: null, actorRole: "system", cancelledBy: "system", cancelReason: "payment_window_over" });
      await tx`UPDATE payments SET status = 'cancelled', updated_at = ${now} WHERE order_id = ${id} AND status = 'initiated'`;
      return ok;
    });
    if (moved) count++;
  }
  return count;
}

export async function completeDeliveredOrders(sql: Sql, policy: PaymentPolicy, now: Date): Promise<number> {
  const rows = await sql<{ id: string; delivered_at: Date | null }[]>`
    SELECT id, delivered_at FROM orders WHERE status = 'delivered' ORDER BY delivered_at LIMIT 200`;
  let count = 0;
  for (const row of rows) {
    if (!isReadyToComplete({ status: "delivered", deliveredAt: row.delivered_at }, policy, now)) continue;
    const moved = await sql.begin((tx) => moveOrder(tx, { orderId: row.id, from: "delivered", to: "completed", now, actorUserId: null, actorRole: "system" }));
    if (moved) count++;
  }
  return count;
}

// ------------------------------------------------------------------ group settlement

/** Closed (or cancelled) groups that still have orders waiting for the outcome: catches up after a failed run. */
export async function listGroupsNeedingSettlement(sql: Sql): Promise<{ id: string; outcome: "closed_successful" | "expired_failed" }[]> {
  const rows = await sql<{ id: string; status: string }[]>`
    SELECT DISTINCT gp.id, gp.status
    FROM group_purchases gp JOIN orders o ON o.group_purchase_id = gp.id
    WHERE gp.status IN ('closed_successful', 'expired_failed', 'cancelled')
      AND o.status IN ('awaiting_group', 'pending_payment')`;
  return rows.map((r) => ({ id: r.id, outcome: r.status === "closed_successful" ? "closed_successful" : "expired_failed" }));
}

/**
 * Apply the settlement plan of a CLOSED group (pure planning in domain/order.ts):
 *  success -> waiting orders become "paid" (seller can proceed) and price differences are queued for refund;
 *  failure -> every paid order is queued for a FULL refund. Unpaid orders expire. Idempotent.
 */
export async function settleGroupBuyOrders(
  sql: Sql,
  input: { groupBuyId: string; outcome: "closed_successful" | "expired_failed"; policy: PaymentPolicy; now: Date },
): Promise<{ transitions: number; refunds: number }> {
  return sql.begin(async (tx) => {
    await tx`SELECT id FROM group_purchases WHERE id = ${input.groupBuyId} FOR UPDATE`;

    const rows = await tx<
      { id: string; status: OrderStatus; quantity: number; unit_price_toman: number; buyer_user_id: string; payment_id: string | null; paid_amount: number | null }[]
    >`
      SELECT o.id, o.status, o.quantity, o.unit_price_toman, o.buyer_user_id,
             pay.id AS payment_id, pay.amount_toman AS paid_amount
      FROM orders o
      LEFT JOIN payments pay ON pay.order_id = o.id AND pay.status = 'verified'
      WHERE o.group_purchase_id = ${input.groupBuyId}`;
    const tierRows = await tx<{ min_quantity: number; unit_price_toman: number }[]>`
      SELECT min_quantity, unit_price_toman FROM group_price_tiers WHERE group_purchase_id = ${input.groupBuyId}`;
    const tiers: PriceTier[] = tierRows.map((t) => ({ minQuantity: t.min_quantity, unitPriceToman: t.unit_price_toman }));

    const orders: SettlementOrder[] = rows.map((r) => ({
      id: r.id,
      status: r.status,
      quantity: r.quantity,
      unitPriceToman: r.unit_price_toman,
      paymentId: r.payment_id,
      paidAmountToman: r.paid_amount ?? 0,
    }));
    const plan = planGroupSettlement({ outcome: input.outcome, orders, tiers, policy: input.policy });
    const byId = new Map(rows.map((r) => [r.id, r]));

    for (const t of plan.transitions) {
      const row = byId.get(t.orderId);
      if (!row) continue;
      await moveOrder(tx, {
        orderId: t.orderId,
        from: row.status,
        to: t.to,
        now: input.now,
        actorUserId: null,
        actorRole: "system",
        note: input.outcome,
        cancelledBy: t.to === "paid" ? null : "system",
        cancelReason: t.to === "refund_pending" ? "group_failed" : t.to === "expired" ? "group_closed" : null,
      });
      if (t.to === "refund_pending") {
        await setParticipant(tx, { groupBuyId: input.groupBuyId, userId: row.buyer_user_id, quantity: row.quantity, status: "withdrawn", now: input.now });
      }
      if (t.to === "expired") {
        await tx`UPDATE payments SET status = 'cancelled', updated_at = ${input.now} WHERE order_id = ${t.orderId} AND status = 'initiated'`;
      }
    }
    for (const r of plan.refunds) {
      await tx`
        INSERT INTO refunds (order_id, payment_id, amount_toman, reason, created_at, updated_at)
        VALUES (${r.orderId}, ${r.paymentId}, ${r.amountToman}, ${r.reason}, ${input.now}, ${input.now})
        ON CONFLICT (payment_id, reason) DO NOTHING`;
    }
    return { transitions: plan.transitions.length, refunds: plan.refunds.length };
  });
}
