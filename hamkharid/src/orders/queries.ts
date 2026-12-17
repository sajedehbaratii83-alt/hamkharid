/**
 * Order creation and reading (PostgreSQL).
 *
 * Authorization is enforced IN SQL: buyers only reach orders with their buyer_user_id, sellers only
 * orders with their seller_profile_id, and the buyer's address is returned to a seller only after payment.
 * Amounts are ALWAYS computed here from stored prices (never from the client).
 */
import type postgres from "postgres";
import { checkInterest, currentTier, effectiveStatus, type PriceTier } from "../domain/group-buy";
import type { ShippingAddress } from "../domain/address";
import { ADDRESS_VISIBLE_TO_SELLER, computeOrderAmounts, type OrderStatus, type OrderType } from "../domain/order";
import type { PaymentPolicy } from "../domain/payment-policy";
import { generatePublicCode } from "./code";
import { addOrderEvent, type Db } from "./internal";
import type { OrderDetail, OrderSummary, PaymentView, RefundView } from "./types";

type Sql = postgres.Sql;

export type CreateOrderRefusal =
  | "not_found"
  | "not_open"
  | "not_started"
  | "ended"
  | "full"
  | "quantity_out_of_range"
  | "own_listing"
  | "offer_not_selected"
  | "offer_expired";

export type CreateOrderResult =
  | { ok: true; orderId: string; created: boolean }
  | { ok: false; code: CreateOrderRefusal }
  | { ok: false; code: "already_has_order"; orderId: string };

async function insertOrder(
  tx: Db,
  o: {
    type: OrderType;
    buyerUserId: string;
    sellerProfileId: string;
    groupBuyId: string | null;
    requestId: string | null;
    offerId: string | null;
    itemTitle: string;
    unitPriceToman: number;
    quantity: number;
    shippingFeeToman: number;
    address: ShippingAddress;
    idempotencyKey: string;
    policy: PaymentPolicy;
    now: Date;
  },
): Promise<string> {
  const amounts = computeOrderAmounts({ unitPriceToman: o.unitPriceToman, quantity: o.quantity, shippingFeeToman: o.shippingFeeToman });
  const expiresAt = new Date(o.now.getTime() + o.policy.orderPaymentWindowMinutes * 60_000);

  // Public code collisions are astronomically unlikely, but retry a couple of times anyway.
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await tx<{ id: string }[]>`
      INSERT INTO orders
        (public_code, type, buyer_user_id, seller_profile_id, group_purchase_id, request_id, offer_id, item_title,
         unit_price_toman, quantity, subtotal_toman, shipping_fee_toman, total_toman,
         ship_recipient, ship_phone, ship_city, ship_address, ship_postal_code,
         status, payment_expires_at, idempotency_key, created_at, updated_at)
      VALUES
        (${generatePublicCode()}, ${o.type}, ${o.buyerUserId}, ${o.sellerProfileId}, ${o.groupBuyId}, ${o.requestId}, ${o.offerId}, ${o.itemTitle},
         ${amounts.unitPriceToman}, ${amounts.quantity}, ${amounts.subtotalToman}, ${amounts.shippingFeeToman}, ${amounts.totalToman},
         ${o.address.recipient}, ${o.address.phoneE164}, ${o.address.city}, ${o.address.address}, ${o.address.postalCode},
         'pending_payment', ${expiresAt}, ${o.idempotencyKey}, ${o.now}, ${o.now})
      ON CONFLICT (public_code) DO NOTHING
      RETURNING id`;
    const row = rows[0];
    if (row) {
      await addOrderEvent(tx, { orderId: row.id, at: o.now, actorUserId: o.buyerUserId, actorRole: "buyer", from: null, to: "pending_payment" });
      return row.id;
    }
  }
  throw new Error("Could not generate a unique order code");
}

/**
 * Create a group-buy order (status pending_payment). Serialized per group by locking the group row, so
 * capacity (max_total_quantity) and "one live order per buyer" cannot be raced. Idempotent by key.
 */
export async function createGroupBuyOrder(
  sql: Sql,
  input: { userId: string; groupBuyId: string; quantity: number; address: ShippingAddress; idempotencyKey: string; policy: PaymentPolicy; now: Date; includeDemo: boolean },
): Promise<CreateOrderResult> {
  return sql.begin(async (tx) => {
    const [gp] = await tx<
      {
        status: "draft" | "active" | "threshold_reached" | "closed_successful" | "expired_failed" | "cancelled";
        starts_at: Date;
        ends_at: Date;
        min_total_quantity: number;
        max_total_quantity: number | null;
        min_per_buyer: number;
        max_per_buyer: number | null;
        shipping_fee_toman: number;
        title: string;
        seller_profile_id: string;
        seller_user_id: string;
      }[]
    >`
      SELECT gp.status, gp.starts_at, gp.ends_at, gp.min_total_quantity, gp.max_total_quantity, gp.min_per_buyer, gp.max_per_buyer,
             gp.shipping_fee_toman, p.title, sp.id AS seller_profile_id, sp.user_id AS seller_user_id
      FROM group_purchases gp
      JOIN products p ON p.id = gp.product_id
      JOIN seller_profiles sp ON sp.id = p.seller_profile_id
      WHERE gp.id = ${input.groupBuyId} AND gp.status <> 'draft' AND p.status = 'active' AND sp.verification_status = 'verified'
        ${input.includeDemo ? tx`` : tx`AND gp.is_demo = false`}
      FOR UPDATE OF gp`;
    if (!gp) return { ok: false as const, code: "not_found" as const };

    // Idempotent retry (double click, refresh): return the order that was already created.
    const [same] = await tx<{ id: string }[]>`
      SELECT id FROM orders WHERE buyer_user_id = ${input.userId} AND idempotency_key = ${input.idempotencyKey}`;
    if (same) return { ok: true as const, orderId: same.id, created: false };

    const [live] = await tx<{ id: string }[]>`
      SELECT id FROM orders
      WHERE buyer_user_id = ${input.userId} AND group_purchase_id = ${input.groupBuyId} AND status NOT IN ('cancelled', 'expired', 'refunded')`;
    if (live) return { ok: false as const, code: "already_has_order" as const, orderId: live.id };

    const [totals] = await tx<{ confirmed: number; reserved: number }[]>`
      SELECT
        COALESCE(SUM(quantity) FILTER (WHERE status IN ('awaiting_group', 'paid', 'processing', 'shipped', 'delivered', 'completed')), 0)::int AS confirmed,
        COALESCE(SUM(quantity) FILTER (WHERE status IN ('awaiting_group', 'paid', 'processing', 'shipped', 'delivered', 'completed')
                                          OR (status = 'pending_payment' AND payment_expires_at > ${input.now})), 0)::int AS reserved
      FROM orders WHERE group_purchase_id = ${input.groupBuyId}`;
    const confirmed = totals?.confirmed ?? 0;
    const reserved = totals?.reserved ?? 0;

    const check = checkInterest({
      displayStatus: effectiveStatus(
        { status: gp.status, minTotalQuantity: gp.min_total_quantity, confirmedQuantity: confirmed, startsAt: gp.starts_at, endsAt: gp.ends_at },
        input.now,
      ),
      quantity: input.quantity,
      minPerBuyer: gp.min_per_buyer,
      maxPerBuyer: gp.max_per_buyer,
      maxTotalQuantity: gp.max_total_quantity,
      confirmedQuantity: reserved,
      isOwnListing: gp.seller_user_id === input.userId,
    });
    if (!check.ok) return { ok: false as const, code: check.code };
    if (input.quantity > 10_000) return { ok: false as const, code: "quantity_out_of_range" as const };
    if (gp.max_total_quantity !== null && reserved + input.quantity > gp.max_total_quantity) return { ok: false as const, code: "full" as const };

    const tierRows = await tx<{ min_quantity: number; unit_price_toman: number }[]>`
      SELECT min_quantity, unit_price_toman FROM group_price_tiers WHERE group_purchase_id = ${input.groupBuyId}`;
    const tiers: PriceTier[] = tierRows.map((t) => ({ minQuantity: t.min_quantity, unitPriceToman: t.unit_price_toman }));
    // The buyer pays the tier that applies NOW (confirmed quantity so far). The policy decides later whether
    // a cheaper final tier is refunded (final_tier_for_all) or not (price_at_join).
    const unitPriceToman = currentTier(tiers, confirmed).unitPriceToman;

    const orderId = await insertOrder(tx, {
      type: "group_buy",
      buyerUserId: input.userId,
      sellerProfileId: gp.seller_profile_id,
      groupBuyId: input.groupBuyId,
      requestId: null,
      offerId: null,
      itemTitle: gp.title,
      unitPriceToman,
      quantity: input.quantity,
      shippingFeeToman: gp.shipping_fee_toman,
      address: input.address,
      idempotencyKey: input.idempotencyKey,
      policy: input.policy,
      now: input.now,
    });
    return { ok: true as const, orderId, created: true };
  });
}

/** Create an order from the offer the buyer SELECTED (Phase 4). Quantity must be inside the offer's range. */
export async function createRfqOrder(
  sql: Sql,
  input: { userId: string; offerId: string; quantity: number; address: ShippingAddress; idempotencyKey: string; policy: PaymentPolicy; now: Date },
): Promise<CreateOrderResult> {
  return sql.begin(async (tx) => {
    const [row] = await tx<
      {
        request_id: string;
        request_status: string;
        selected_offer_id: string | null;
        title: string;
        offer_status: string;
        offer_expires_at: Date;
        min_quantity: number;
        available_quantity: number;
        shipping_fee_toman: number;
        seller_profile_id: string;
      }[]
    >`
      SELECT r.id AS request_id, r.status AS request_status, r.selected_offer_id, r.title,
             o.status AS offer_status, o.expires_at AS offer_expires_at, o.min_quantity, o.available_quantity,
             o.shipping_fee_toman, o.seller_profile_id
      FROM seller_offers o
      JOIN buyer_requests r ON r.id = o.request_id AND r.buyer_user_id = ${input.userId}
      WHERE o.id = ${input.offerId}
      FOR UPDATE OF r`;
    if (!row) return { ok: false as const, code: "not_found" as const };

    const [same] = await tx<{ id: string }[]>`SELECT id FROM orders WHERE buyer_user_id = ${input.userId} AND idempotency_key = ${input.idempotencyKey}`;
    if (same) return { ok: true as const, orderId: same.id, created: false };

    const [live] = await tx<{ id: string }[]>`
      SELECT id FROM orders WHERE offer_id = ${input.offerId} AND status NOT IN ('cancelled', 'expired', 'refunded')`;
    if (live) return { ok: false as const, code: "already_has_order" as const, orderId: live.id };

    if (row.request_status !== "offer_selected" || row.selected_offer_id !== input.offerId || row.offer_status !== "selected") {
      return { ok: false as const, code: "offer_not_selected" as const };
    }
    if (input.now.getTime() >= row.offer_expires_at.getTime()) return { ok: false as const, code: "offer_expired" as const };
    if (!Number.isSafeInteger(input.quantity) || input.quantity < row.min_quantity || input.quantity > row.available_quantity) {
      return { ok: false as const, code: "quantity_out_of_range" as const };
    }

    const tierRows = await tx<{ min_quantity: number; unit_price_toman: number }[]>`
      SELECT min_quantity, unit_price_toman FROM offer_price_tiers WHERE offer_id = ${input.offerId}`;
    const tiers: PriceTier[] = tierRows.map((t) => ({ minQuantity: t.min_quantity, unitPriceToman: t.unit_price_toman }));
    const unitPriceToman = currentTier(tiers, input.quantity).unitPriceToman;

    const orderId = await insertOrder(tx, {
      type: "rfq",
      buyerUserId: input.userId,
      sellerProfileId: row.seller_profile_id,
      groupBuyId: null,
      requestId: row.request_id,
      offerId: input.offerId,
      itemTitle: row.title,
      unitPriceToman,
      quantity: input.quantity,
      shippingFeeToman: row.shipping_fee_toman,
      address: input.address,
      idempotencyKey: input.idempotencyKey,
      policy: input.policy,
      now: input.now,
    });
    return { ok: true as const, orderId, created: true };
  });
}

// ------------------------------------------------------------------ reading

interface OrderRow {
  id: string;
  public_code: string;
  type: OrderType;
  buyer_user_id: string;
  seller_profile_id: string;
  seller_name: string;
  group_purchase_id: string | null;
  request_id: string | null;
  offer_id: string | null;
  item_title: string;
  unit_price_toman: number;
  quantity: number;
  subtotal_toman: number;
  shipping_fee_toman: number;
  total_toman: number;
  ship_recipient: string;
  ship_phone: string;
  ship_city: string;
  ship_address: string;
  ship_postal_code: string;
  status: OrderStatus;
  payment_expires_at: Date | null;
  cancel_reason: string | null;
  paid_at: Date | null;
  shipped_at: Date | null;
  delivered_at: Date | null;
  completed_at: Date | null;
  cancelled_at: Date | null;
  created_at: Date;
}

const orderColumns = (sql: Sql) => sql`
  o.id, o.public_code, o.type, o.buyer_user_id, o.seller_profile_id, sp.store_name AS seller_name,
  o.group_purchase_id, o.request_id, o.offer_id, o.item_title, o.unit_price_toman, o.quantity, o.subtotal_toman,
  o.shipping_fee_toman, o.total_toman, o.ship_recipient, o.ship_phone, o.ship_city, o.ship_address, o.ship_postal_code,
  o.status, o.payment_expires_at, o.cancel_reason, o.paid_at, o.shipped_at, o.delivered_at, o.completed_at,
  o.cancelled_at, o.created_at`;

function toSummary(r: OrderRow, withBuyerCity: boolean): OrderSummary {
  return {
    id: r.id,
    publicCode: r.public_code,
    type: r.type,
    itemTitle: r.item_title,
    quantity: r.quantity,
    totalToman: r.total_toman,
    status: r.status,
    sellerName: r.seller_name,
    createdAt: r.created_at,
    paymentExpiresAt: r.payment_expires_at,
    buyerCity: withBuyerCity ? r.ship_city : null,
  };
}

async function toDetail(sql: Sql, r: OrderRow, showAddress: boolean): Promise<OrderDetail> {
  const [payments, refunds, shipments, events] = await Promise.all([
    sql<{ id: string; status: PaymentView["status"]; amount_toman: number; created_at: Date }[]>`
      SELECT id, status, amount_toman, created_at FROM payments WHERE order_id = ${r.id} ORDER BY created_at`,
    sql<{ id: string; amount_toman: number; reason: string; status: RefundView["status"] }[]>`
      SELECT id, amount_toman, reason, status FROM refunds WHERE order_id = ${r.id} ORDER BY created_at`,
    sql<{ carrier: string; tracking_code: string; note: string | null }[]>`
      SELECT carrier, tracking_code, note FROM shipments WHERE order_id = ${r.id}`,
    sql<{ occurred_at: Date; to_status: OrderStatus; actor_role: string; note: string | null }[]>`
      SELECT occurred_at, to_status, actor_role, note FROM order_events WHERE order_id = ${r.id} ORDER BY id`,
  ]);
  const shipment = shipments[0];
  return {
    ...toSummary(r, false),
    buyerUserId: r.buyer_user_id,
    sellerProfileId: r.seller_profile_id,
    groupPurchaseId: r.group_purchase_id,
    requestId: r.request_id,
    offerId: r.offer_id,
    unitPriceToman: r.unit_price_toman,
    subtotalToman: r.subtotal_toman,
    shippingFeeToman: r.shipping_fee_toman,
    address: showAddress
      ? { recipient: r.ship_recipient, phoneE164: r.ship_phone, city: r.ship_city, address: r.ship_address, postalCode: r.ship_postal_code }
      : null,
    cancelReason: r.cancel_reason,
    paidAt: r.paid_at,
    shippedAt: r.shipped_at,
    deliveredAt: r.delivered_at,
    completedAt: r.completed_at,
    cancelledAt: r.cancelled_at,
    shipment: shipment ? { carrier: shipment.carrier, trackingCode: shipment.tracking_code, note: shipment.note } : null,
    payments: payments.map((p) => ({ id: p.id, status: p.status, amountToman: p.amount_toman, createdAt: p.created_at })),
    refunds: refunds.map((x) => ({ id: x.id, amountToman: x.amount_toman, reason: x.reason, status: x.status })),
    events: events.map((e) => ({ at: e.occurred_at, toStatus: e.to_status, actorRole: e.actor_role, note: e.note })),
  };
}

/** The buyer's own order (scoped by buyer_user_id; anyone else gets null). */
export async function getOrderForBuyer(sql: Sql, input: { orderId: string; userId: string }): Promise<OrderDetail | null> {
  const rows = await sql<OrderRow[]>`
    SELECT ${orderColumns(sql)}
    FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.id = ${input.orderId} AND o.buyer_user_id = ${input.userId}`;
  return rows[0] ? toDetail(sql, rows[0], true) : null;
}

/**
 * The seller's order (scoped by seller_profile_id). The buyer's address is returned ONLY after payment.
 */
export async function getOrderForSeller(sql: Sql, input: { orderId: string; sellerProfileId: string }): Promise<OrderDetail | null> {
  const rows = await sql<OrderRow[]>`
    SELECT ${orderColumns(sql)}
    FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.id = ${input.orderId} AND o.seller_profile_id = ${input.sellerProfileId}
      AND o.paid_at IS NOT NULL`;
  const row = rows[0];
  return row ? toDetail(sql, row, ADDRESS_VISIBLE_TO_SELLER.includes(row.status)) : null;
}

export async function listOrdersForBuyer(sql: Sql, input: { userId: string }): Promise<OrderSummary[]> {
  const rows = await sql<OrderRow[]>`
    SELECT ${orderColumns(sql)}
    FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.buyer_user_id = ${input.userId}
    ORDER BY o.created_at DESC LIMIT 100`;
  return rows.map((r) => toSummary(r, false));
}

/** Sellers only see orders that were really PAID (paid_at is set); unpaid/expired/abandoned orders are invisible to them. */
export async function listOrdersForSeller(sql: Sql, input: { sellerProfileId: string }): Promise<OrderSummary[]> {
  const rows = await sql<OrderRow[]>`
    SELECT ${orderColumns(sql)}
    FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.seller_profile_id = ${input.sellerProfileId} AND o.paid_at IS NOT NULL
    ORDER BY o.created_at DESC LIMIT 100`;
  return rows.map((r) => toSummary(r, true));
}

// ------------------------------------------------------------------ checkout information

export interface RfqCheckoutInfo {
  requestId: string;
  requestTitle: string;
  requestQuantity: number;
  requestStatus: string;
  selectedOfferId: string | null;
  offerStatus: string;
  offerExpiresAt: Date;
  sellerName: string;
  minQuantity: number;
  availableQuantity: number;
  shippingFeeToman: number;
  tiers: PriceTier[];
}

/** What the buyer needs to check out the offer they SELECTED. Scoped by the request owner. */
export async function getRfqCheckoutInfo(sql: Sql, input: { userId: string; offerId: string }): Promise<RfqCheckoutInfo | null> {
  const rows = await sql<
    {
      request_id: string;
      title: string;
      quantity: number;
      request_status: string;
      selected_offer_id: string | null;
      offer_status: string;
      expires_at: Date;
      store_name: string;
      min_quantity: number;
      available_quantity: number;
      shipping_fee_toman: number;
      tiers: unknown;
    }[]
  >`
    SELECT r.id AS request_id, r.title, r.quantity, r.status AS request_status, r.selected_offer_id,
           o.status AS offer_status, o.expires_at, sp.store_name, o.min_quantity, o.available_quantity, o.shipping_fee_toman,
           (SELECT COALESCE(json_agg(json_build_object('minQuantity', t.min_quantity, 'unitPriceToman', t.unit_price_toman) ORDER BY t.min_quantity), '[]'::json)
              FROM offer_price_tiers t WHERE t.offer_id = o.id) AS tiers
    FROM seller_offers o
    JOIN buyer_requests r ON r.id = o.request_id AND r.buyer_user_id = ${input.userId}
    JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.id = ${input.offerId}`;
  const row = rows[0];
  if (!row || !Array.isArray(row.tiers) || row.tiers.length === 0) return null;
  return {
    requestId: row.request_id,
    requestTitle: row.title,
    requestQuantity: row.quantity,
    requestStatus: row.request_status,
    selectedOfferId: row.selected_offer_id,
    offerStatus: row.offer_status,
    offerExpiresAt: row.expires_at,
    sellerName: row.store_name,
    minQuantity: row.min_quantity,
    availableQuantity: row.available_quantity,
    shippingFeeToman: row.shipping_fee_toman,
    tiers: row.tiers as PriceTier[],
  };
}
