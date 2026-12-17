import path from "node:path";
import { describe, expect, it } from "vitest";
import type postgres from "postgres";
import type { ShippingAddress } from "../domain/address";
import type { PaymentPolicy } from "../domain/payment-policy";
import { signWebhookBody, verifyWebhookSignature, type PaymentEvent } from "../domain/payment";
import { settleExpiredGroupBuys } from "../marketplace/queries";
import { parseWebhookBody, TestPaymentProvider } from "../payments/test-provider";
import {
  buyerConfirmDelivery,
  cancelOrderByBuyer,
  completeDeliveredOrders,
  createPaymentAttempt,
  expireUnpaidOrders,
  listGroupsNeedingSettlement,
  processPaymentEvent,
  processPendingRefunds,
  sellerShip,
  sellerStartProcessing,
  settleGroupBuyOrders,
} from "./payment-flow";
import { createGroupBuyOrder, createRfqOrder, getOrderForBuyer, getOrderForSeller, listOrdersForSeller } from "./queries";

/**
 * Orders / payments / refunds against a REAL PostgreSQL database.
 *   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/hamkharid_test npm test
 * Uses the sandbox TestPaymentProvider (no network, no money). Use a throw-away database.
 */
const url = process.env.TEST_DATABASE_URL;
const SECRET = "t".repeat(40);
const DAY = 24 * 3600 * 1000;
type Sql = postgres.Sql;
const rand = () => Math.random().toString(36).slice(2, 10);

const policy: PaymentPolicy = {
  groupBuyPaymentTiming: "pay_on_join",
  groupBuyPriceRule: "final_tier_for_all",
  groupBuyFailedThreshold: "refund_all",
  groupBuyWithdrawBeforeClose: true,
  buyerCancelUntil: "before_shipping",
  orderPaymentWindowMinutes: 30,
  completionGraceDays: 0,
};
const address: ShippingAddress = { recipient: "علی رضایی", phoneE164: "+989123456789", city: "مشهد", address: "خیابان امام رضا پلاک ۱۰", postalCode: "9187612345" };

async function getSql(): Promise<Sql> {
  const postgresModule = (await import("postgres")).default;
  const { runMigrations } = await import("../db/migrate");
  const sql = postgresModule(url as string, { max: 10, onnotice: () => {} });
  await runMigrations(sql, path.join(process.cwd(), "src", "db", "migrations"));
  return sql;
}

async function createUser(sql: Sql): Promise<string> {
  let digits = "";
  for (let i = 0; i < 9; i++) digits += Math.floor(Math.random() * 10);
  const [row] = await sql<{ id: string }[]>`INSERT INTO users (phone_e164, phone_verified_at) VALUES (${`+989${digits}`}, now()) RETURNING id`;
  return (row as { id: string }).id;
}

async function createSeller(sql: Sql) {
  const userId = await createUser(sql);
  await sql`INSERT INTO user_roles (user_id, role) VALUES (${userId}, 'seller') ON CONFLICT DO NOTHING`;
  const slug = `s-${rand()}`;
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO seller_profiles (user_id, store_name, slug, verification_status) VALUES (${userId}, ${`Store ${slug}`}, ${slug}, 'verified') RETURNING id`;
  return { userId, sellerId: (row as { id: string }).id };
}

async function createGroupBuy(
  sql: Sql,
  seller: { sellerId: string },
  o: { minTotal: number; maxTotal?: number; tiers: { minQuantity: number; unitPriceToman: number }[]; shipping?: number; endsAt?: Date },
): Promise<string> {
  const [category] = await sql<{ id: string }[]>`SELECT id FROM categories WHERE slug = 'digital'`;
  const [product] = await sql<{ id: string }[]>`
    INSERT INTO products (seller_profile_id, category_id, title, search_text, status)
    VALUES (${seller.sellerId}, ${(category as { id: string }).id}, ${`کالا ${rand()}`}, 'x', 'active') RETURNING id`;
  const [gb] = await sql<{ id: string }[]>`
    INSERT INTO group_purchases (product_id, status, min_total_quantity, max_total_quantity, starts_at, ends_at, shipping_fee_toman)
    VALUES (${(product as { id: string }).id}, 'active', ${o.minTotal}, ${o.maxTotal ?? null}, ${new Date(Date.now() - DAY)},
            ${o.endsAt ?? new Date(Date.now() + 3 * DAY)}, ${o.shipping ?? 0}) RETURNING id`;
  const id = (gb as { id: string }).id;
  for (const t of o.tiers) await sql`INSERT INTO group_price_tiers (group_purchase_id, min_quantity, unit_price_toman) VALUES (${id}, ${t.minQuantity}, ${t.unitPriceToman})`;
  return id;
}

/** The "gateway" reports a result and we process the signed webhook it would send. */
async function gatewayReports(sql: Sql, provider: TestPaymentProvider, providerRef: string, result: "succeeded" | "failed", now = new Date()) {
  const signed = await provider.simulateResult(providerRef, result, SECRET);
  if (!signed) throw new Error("transaction already settled");
  expect(verifyWebhookSignature(SECRET, signed.rawBody, signed.signature)).toBe(true);
  const event = parseWebhookBody(signed.rawBody) as PaymentEvent;
  return processPaymentEvent(sql, provider, event, now);
}

async function payOrder(sql: Sql, provider: TestPaymentProvider, orderId: string, userId: string, result: "succeeded" | "failed" = "succeeded") {
  const started = await createPaymentAttempt(sql, { orderId, userId, provider, now: new Date() });
  if (!started.ok) throw new Error(`payment attempt failed: ${started.code}`);
  const [payment] = await sql<{ provider_ref: string }[]>`SELECT provider_ref FROM payments WHERE id = ${started.paymentId}`;
  const ref = (payment as { provider_ref: string }).provider_ref;
  return { paymentId: started.paymentId, ref, outcome: await gatewayReports(sql, provider, ref, result) };
}

async function orderStatus(sql: Sql, id: string): Promise<string> {
  const [row] = await sql<{ status: string }[]>`SELECT status FROM orders WHERE id = ${id}`;
  return (row as { status: string }).status;
}

async function buyGroup(sql: Sql, groupId: string, userId: string, quantity: number) {
  const result = await createGroupBuyOrder(sql, { userId, groupBuyId: groupId, quantity, address, idempotencyKey: crypto.randomUUID(), policy, now: new Date(), includeDemo: true });
  if (!result.ok) throw new Error(`createGroupBuyOrder failed: ${result.code}`);
  return result.orderId;
}

describe.skipIf(!url)("orders & payments SQL (postgres)", () => {
  it("group buy success: pay -> awaiting_group -> deadline -> paid, tier difference refunded (final_tier_for_all)", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 4, tiers: [{ minQuantity: 1, unitPriceToman: 1000 }, { minQuantity: 3, unitPriceToman: 900 }], shipping: 50 });
    const [b1, b2] = [await createUser(sql), await createUser(sql)];

    const o1 = await buyGroup(sql, gb, b1, 2);
    const o2 = await buyGroup(sql, gb, b2, 2);
    expect((await getOrderForBuyer(sql, { orderId: o1, userId: b1 }))?.totalToman).toBe(2050); // 2 x 1000 + 50
    expect((await payOrder(sql, provider, o1, b1)).outcome.outcome).toBe("payment_verified");
    expect(await orderStatus(sql, o1)).toBe("awaiting_group");
    await payOrder(sql, provider, o2, b2);

    const [group] = await sql<{ status: string }[]>`SELECT status FROM group_purchases WHERE id = ${gb}`;
    expect(group?.status).toBe("threshold_reached"); // 4 confirmed >= 4
    const [parts] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM group_participants WHERE group_purchase_id = ${gb} AND status = 'confirmed'`;
    expect(parts?.n).toBe(2);

    await sql`UPDATE group_purchases SET ends_at = now() - interval '1 hour', starts_at = now() - interval '2 days' WHERE id = ${gb}`;
    await settleExpiredGroupBuys(sql, new Date());
    const needing = await listGroupsNeedingSettlement(sql);
    expect(needing).toContainEqual({ id: gb, outcome: "closed_successful" });
    const plan = await settleGroupBuyOrders(sql, { groupBuyId: gb, outcome: "closed_successful", policy, now: new Date() });
    expect(plan.refunds).toBe(2);
    expect(await orderStatus(sql, o1)).toBe("paid");
    expect(await orderStatus(sql, o2)).toBe("paid");

    const refunds = await sql<{ amount_toman: number; reason: string }[]>`SELECT amount_toman, reason FROM refunds WHERE order_id = ${o1}`;
    expect(refunds).toEqual([{ amount_toman: 200, reason: "price_adjustment" }]); // (1000 - 900) x 2

    // Idempotent: settling again changes nothing.
    expect(await settleGroupBuyOrders(sql, { groupBuyId: gb, outcome: "closed_successful", policy, now: new Date() })).toEqual({ transitions: 0, refunds: 0 });

    const sent = await processPendingRefunds(sql, provider, new Date());
    expect(sent.succeeded).toBeGreaterThanOrEqual(2);
    expect((await getOrderForBuyer(sql, { orderId: o1, userId: b1 }))?.refunds[0]?.status).toBe("succeeded");
    await sql.end();
  });

  it("group buy failure: every paid order is fully refunded, order ends 'refunded', participant withdrawn", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 10, tiers: [{ minQuantity: 1, unitPriceToman: 1000 }] });
    const buyer = await createUser(sql);
    const order = await buyGroup(sql, gb, buyer, 2);
    await payOrder(sql, provider, order, buyer);

    await sql`UPDATE group_purchases SET ends_at = now() - interval '1 hour', starts_at = now() - interval '2 days' WHERE id = ${gb}`;
    await settleExpiredGroupBuys(sql, new Date());
    await settleGroupBuyOrders(sql, { groupBuyId: gb, outcome: "expired_failed", policy, now: new Date() });
    expect(await orderStatus(sql, order)).toBe("refund_pending");

    await processPendingRefunds(sql, provider, new Date());
    expect(await orderStatus(sql, order)).toBe("refunded");
    const detail = await getOrderForBuyer(sql, { orderId: order, userId: buyer });
    expect(detail?.refunds).toEqual([expect.objectContaining({ amountToman: 2000, reason: "group_failed", status: "succeeded" })]);
    const [part] = await sql<{ status: string }[]>`SELECT status FROM group_participants WHERE group_purchase_id = ${gb} AND user_id = ${buyer}`;
    expect(part?.status).toBe("withdrawn");
    await sql.end();
  });

  it("webhooks are idempotent and never trusted blindly", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, tiers: [{ minQuantity: 1, unitPriceToman: 1000 }] });
    const buyer = await createUser(sql);
    const order = await buyGroup(sql, gb, buyer, 1);
    const started = await createPaymentAttempt(sql, { orderId: order, userId: buyer, provider, now: new Date() });
    if (!started.ok) throw new Error("setup");
    const [p] = await sql<{ provider_ref: string; amount_toman: number }[]>`SELECT provider_ref, amount_toman FROM payments WHERE id = ${started.paymentId}`;
    const ref = (p as { provider_ref: string }).provider_ref;
    const base: PaymentEvent = { eventId: `e-${rand()}`, paymentId: started.paymentId, providerRef: ref, status: "succeeded", amountToman: 1000, currency: "IRT" };
    const now = new Date();

    // 1) The "webhook" claims success but the gateway never confirmed: nothing happens.
    expect((await processPaymentEvent(sql, provider, base, now)).outcome).toBe("ignored:verification_pending");
    expect(await orderStatus(sql, order)).toBe("pending_payment");

    // 2) Wrong amount in the event is rejected even if the gateway later confirms.
    await provider.simulateResult(ref, "succeeded", SECRET);
    expect((await processPaymentEvent(sql, provider, { ...base, eventId: `e-${rand()}`, amountToman: 1 }, now)).outcome).toBe("rejected:amount_mismatch");
    expect(await orderStatus(sql, order)).toBe("pending_payment");

    // 3) The real event succeeds once; replays (same id or new id) change nothing.
    const good = { ...base, eventId: `e-${rand()}` };
    expect((await processPaymentEvent(sql, provider, good, now)).outcome).toBe("payment_verified");
    expect((await processPaymentEvent(sql, provider, good, now)).outcome).toBe("duplicate_event");
    expect((await processPaymentEvent(sql, provider, { ...good, eventId: `e-${rand()}` }, now)).outcome).toBe("ignored:already_processed");
    expect(await orderStatus(sql, order)).toBe("awaiting_group");
    const [verified] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM payments WHERE order_id = ${order} AND status = 'verified'`;
    expect(verified?.n).toBe(1);

    // 4) Unknown payment ids are recorded and ignored.
    expect((await processPaymentEvent(sql, provider, { ...base, eventId: `e-${rand()}`, paymentId: crypto.randomUUID() }, now)).outcome).toBe("unknown_payment");
    // 5) A forged signature never reaches processing.
    const raw = JSON.stringify(good);
    expect(verifyWebhookSignature(SECRET, raw, signWebhookBody("wrong-secret".padEnd(40, "x"), raw))).toBe(false);
    await sql.end();
  });

  it("two simultaneous identical webhooks: processed exactly once", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, tiers: [{ minQuantity: 1, unitPriceToman: 500 }] });
    const buyer = await createUser(sql);
    const order = await buyGroup(sql, gb, buyer, 1);
    const started = await createPaymentAttempt(sql, { orderId: order, userId: buyer, provider, now: new Date() });
    if (!started.ok) throw new Error("setup");
    const [p] = await sql<{ provider_ref: string }[]>`SELECT provider_ref FROM payments WHERE id = ${started.paymentId}`;
    const ref = (p as { provider_ref: string }).provider_ref;
    await provider.simulateResult(ref, "succeeded", SECRET);
    const event: PaymentEvent = { eventId: `e-${rand()}`, paymentId: started.paymentId, providerRef: ref, status: "succeeded", amountToman: 500, currency: "IRT" };

    const results = await Promise.all([processPaymentEvent(sql, provider, event, new Date()), processPaymentEvent(sql, provider, event, new Date())]);
    expect(results.map((r) => r.outcome).sort()).toEqual(["duplicate_event", "payment_verified"]);
    const [events] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM order_events WHERE order_id = ${order} AND to_status = 'awaiting_group'`;
    expect(events?.n).toBe(1);
    await sql.end();
  });

  it("duplicate payment on a paid order and a late payment on an expired order are refunded, never double-ordered", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 5, tiers: [{ minQuantity: 1, unitPriceToman: 700 }] });
    const buyer = await createUser(sql);
    const order = await buyGroup(sql, gb, buyer, 1);

    // Two attempts are started before either pays; both succeed at the gateway.
    const a = await createPaymentAttempt(sql, { orderId: order, userId: buyer, provider, now: new Date() });
    const b = await createPaymentAttempt(sql, { orderId: order, userId: buyer, provider, now: new Date() });
    if (!a.ok || !b.ok) throw new Error("setup");
    const refOf = async (id: string) => ((await sql<{ provider_ref: string }[]>`SELECT provider_ref FROM payments WHERE id = ${id}`)[0] as { provider_ref: string }).provider_ref;
    expect((await gatewayReports(sql, provider, await refOf(a.paymentId), "succeeded")).outcome).toBe("payment_verified");
    expect((await gatewayReports(sql, provider, await refOf(b.paymentId), "succeeded")).outcome).toBe("refund_queued:duplicate_payment");
    const [dup] = await sql<{ status: string }[]>`SELECT status FROM payments WHERE id = ${b.paymentId}`;
    expect(dup?.status).toBe("duplicate");

    // Late payment: the order expired before the money arrived.
    const lateOrder = await createGroupBuyOrder(sql, { userId: await createUser(sql), groupBuyId: gb, quantity: 1, address, idempotencyKey: crypto.randomUUID(), policy, now: new Date(), includeDemo: true });
    if (!lateOrder.ok) throw new Error("setup");
    const lateBuyer = ((await sql<{ buyer_user_id: string }[]>`SELECT buyer_user_id FROM orders WHERE id = ${lateOrder.orderId}`)[0] as { buyer_user_id: string }).buyer_user_id;
    const attempt = await createPaymentAttempt(sql, { orderId: lateOrder.orderId, userId: lateBuyer, provider, now: new Date() });
    if (!attempt.ok) throw new Error("setup");
    await sql`UPDATE orders SET payment_expires_at = now() - interval '1 minute' WHERE id = ${lateOrder.orderId}`;
    expect(await expireUnpaidOrders(sql, new Date())).toBeGreaterThanOrEqual(1);
    expect(await orderStatus(sql, lateOrder.orderId)).toBe("expired");
    expect((await gatewayReports(sql, provider, await refOf(attempt.paymentId), "succeeded")).outcome).toBe("refund_queued:late_payment");
    expect(await orderStatus(sql, lateOrder.orderId)).toBe("expired"); // money is refunded, the order is NOT resurrected
    await processPendingRefunds(sql, provider, new Date());
    const refunds = await sql<{ status: string }[]>`SELECT status FROM refunds WHERE order_id IN (${order}, ${lateOrder.orderId})`;
    expect(refunds.every((r) => r.status === "succeeded")).toBe(true);
    await sql.end();
  });

  it("buyer cancellation: unpaid = no refund; paid = full refund; only the owner; after shipping = refused", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, tiers: [{ minQuantity: 1, unitPriceToman: 1000 }] });
    const buyer = await createUser(sql);
    const stranger = await createUser(sql);

    const unpaid = await buyGroup(sql, gb, buyer, 1);
    expect(await cancelOrderByBuyer(sql, { orderId: unpaid, userId: stranger, policy, now: new Date() })).toEqual({ ok: false, code: "not_found" });
    expect(await cancelOrderByBuyer(sql, { orderId: unpaid, userId: buyer, policy, now: new Date() })).toEqual({ ok: true, refund: false });
    expect(await orderStatus(sql, unpaid)).toBe("cancelled");
    expect(await cancelOrderByBuyer(sql, { orderId: unpaid, userId: buyer, policy, now: new Date() })).toMatchObject({ ok: false });

    const paid = await buyGroup(sql, gb, buyer, 1);
    await payOrder(sql, provider, paid, buyer);
    expect(await cancelOrderByBuyer(sql, { orderId: paid, userId: buyer, policy, now: new Date() })).toEqual({ ok: true, refund: true });
    expect(await orderStatus(sql, paid)).toBe("refund_pending");
    await processPendingRefunds(sql, provider, new Date());
    expect(await orderStatus(sql, paid)).toBe("refunded");

    // The withdrawal rule comes from the policy.
    const strict = { ...policy, groupBuyWithdrawBeforeClose: false };
    const held = await buyGroup(sql, gb, buyer, 1);
    await payOrder(sql, provider, held, buyer);
    expect(await cancelOrderByBuyer(sql, { orderId: held, userId: buyer, policy: strict, now: new Date() })).toEqual({ ok: false, code: "withdraw_not_allowed" });
    await sql.end();
  });

  it("order creation: idempotent by key, one live order per buyer and group, capacity respected, own listing refused", async () => {
    const sql = await getSql();
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, maxTotal: 3, tiers: [{ minQuantity: 1, unitPriceToman: 100 }] });
    const buyer = await createUser(sql);
    const key = crypto.randomUUID();
    const input = { userId: buyer, groupBuyId: gb, quantity: 2, address, idempotencyKey: key, policy, now: new Date(), includeDemo: true };

    const first = await createGroupBuyOrder(sql, input);
    const retry = await createGroupBuyOrder(sql, input);
    expect(first).toMatchObject({ ok: true, created: true });
    expect(retry).toMatchObject({ ok: true, created: false });
    if (first.ok && retry.ok) expect(retry.orderId).toBe(first.orderId);

    expect(await createGroupBuyOrder(sql, { ...input, idempotencyKey: crypto.randomUUID() })).toMatchObject({ ok: false, code: "already_has_order" });
    // Capacity: 2 reserved by the unpaid order, only 1 left.
    expect(await createGroupBuyOrder(sql, { ...input, userId: await createUser(sql), idempotencyKey: crypto.randomUUID(), quantity: 2 })).toEqual({ ok: false, code: "full" });
    expect(await createGroupBuyOrder(sql, { ...input, userId: await createUser(sql), idempotencyKey: crypto.randomUUID(), quantity: 1 })).toMatchObject({ ok: true });
    expect(await createGroupBuyOrder(sql, { ...input, userId: seller.userId, idempotencyKey: crypto.randomUUID(), quantity: 1 })).toEqual({ ok: false, code: "own_listing" });
    expect(await createGroupBuyOrder(sql, { ...input, userId: await createUser(sql), idempotencyKey: crypto.randomUUID(), groupBuyId: crypto.randomUUID() })).toEqual({ ok: false, code: "not_found" });
    await sql.end();
  });

  it("parallel orders for the last seats: capacity is never exceeded", async () => {
    const sql = await getSql();
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, maxTotal: 2, tiers: [{ minQuantity: 1, unitPriceToman: 100 }] });
    const users = await Promise.all([createUser(sql), createUser(sql), createUser(sql), createUser(sql)]);
    const results = await Promise.all(
      users.map((userId) => createGroupBuyOrder(sql, { userId, groupBuyId: gb, quantity: 1, address, idempotencyKey: crypto.randomUUID(), policy, now: new Date(), includeDemo: true })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    await sql.end();
  });

  it("seller visibility and fulfillment: unpaid orders are invisible, the address appears only after payment, strict status flow", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const other = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, tiers: [{ minQuantity: 1, unitPriceToman: 1000 }] });
    const buyer = await createUser(sql);
    const order = await buyGroup(sql, gb, buyer, 1);

    expect(await getOrderForSeller(sql, { orderId: order, sellerProfileId: seller.sellerId })).toBeNull(); // unpaid
    expect((await listOrdersForSeller(sql, { sellerProfileId: seller.sellerId })).some((o) => o.id === order)).toBe(false);

    await payOrder(sql, provider, order, buyer);
    // While the group is open the order is "awaiting_group": still no address for the seller.
    expect((await getOrderForSeller(sql, { orderId: order, sellerProfileId: seller.sellerId }))?.address).toBeNull();
    expect(await sellerStartProcessing(sql, { orderId: order, sellerProfileId: seller.sellerId, actorUserId: seller.userId, now: new Date() })).toEqual({ ok: false, code: "wrong_status" });

    await sql`UPDATE group_purchases SET ends_at = now() - interval '1 hour', starts_at = now() - interval '2 days' WHERE id = ${gb}`;
    await settleExpiredGroupBuys(sql, new Date());
    await settleGroupBuyOrders(sql, { groupBuyId: gb, outcome: "closed_successful", policy, now: new Date() });

    expect((await getOrderForSeller(sql, { orderId: order, sellerProfileId: seller.sellerId }))?.address?.city).toBe("مشهد");
    expect(await getOrderForSeller(sql, { orderId: order, sellerProfileId: other.sellerId })).toBeNull(); // another seller
    expect(await sellerStartProcessing(sql, { orderId: order, sellerProfileId: other.sellerId, actorUserId: other.userId, now: new Date() })).toEqual({ ok: false, code: "not_found" });

    const ship = { orderId: order, sellerProfileId: seller.sellerId, actorUserId: seller.userId, carrier: "پست", trackingCode: "ABC123", note: null, now: new Date() };
    expect(await sellerShip(sql, ship)).toEqual({ ok: false, code: "wrong_status" }); // must start processing first
    expect(await sellerStartProcessing(sql, { orderId: order, sellerProfileId: seller.sellerId, actorUserId: seller.userId, now: new Date() })).toEqual({ ok: true });
    expect(await sellerShip(sql, ship)).toEqual({ ok: true });
    expect(await buyerConfirmDelivery(sql, { orderId: order, userId: await createUser(sql), now: new Date() })).toEqual({ ok: false, code: "not_found" });
    expect(await buyerConfirmDelivery(sql, { orderId: order, userId: buyer, now: new Date() })).toEqual({ ok: true });
    expect(await completeDeliveredOrders(sql, policy, new Date())).toBeGreaterThanOrEqual(1);
    expect(await orderStatus(sql, order)).toBe("completed");

    // Once shipped, cancelling is no longer possible.
    expect(await cancelOrderByBuyer(sql, { orderId: order, userId: buyer, policy, now: new Date() })).toMatchObject({ ok: false });
    await sql.end();
  });

  it("RFQ order from the selected offer: quantity range enforced, payment converts the request and accepts the offer", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const buyer = await createUser(sql);
    const [cat] = await sql<{ id: string }[]>`SELECT id FROM categories WHERE slug = 'digital'`;
    const [req] = await sql<{ id: string }[]>`
      INSERT INTO buyer_requests (buyer_user_id, category_id, title, quantity, delivery_city, needed_within_days, search_text, expires_at, created_at)
      VALUES (${buyer}, ${(cat as { id: string }).id}, 'درخواست تست', 10, 'مشهد', 7, 'x', now() + interval '10 days', now()) RETURNING id`;
    const requestId = (req as { id: string }).id;
    const [offer] = await sql<{ id: string }[]>`
      INSERT INTO seller_offers (request_id, seller_profile_id, min_quantity, available_quantity, shipping_fee_toman, delivery_days, status, expires_at)
      VALUES (${requestId}, ${seller.sellerId}, 5, 20, 100, 3, 'selected', now() + interval '3 days') RETURNING id`;
    const offerId = (offer as { id: string }).id;
    await sql`INSERT INTO offer_price_tiers (offer_id, min_quantity, unit_price_toman) VALUES (${offerId}, 5, 2000), (${offerId}, 10, 1800)`;
    await sql`UPDATE buyer_requests SET status = 'offer_selected', selected_offer_id = ${offerId} WHERE id = ${requestId}`;

    const base = { userId: buyer, offerId, address, policy, now: new Date() };
    expect(await createRfqOrder(sql, { ...base, quantity: 4, idempotencyKey: crypto.randomUUID() })).toEqual({ ok: false, code: "quantity_out_of_range" });
    expect(await createRfqOrder(sql, { ...base, quantity: 21, idempotencyKey: crypto.randomUUID() })).toEqual({ ok: false, code: "quantity_out_of_range" });
    expect(await createRfqOrder(sql, { ...base, userId: await createUser(sql), quantity: 10, idempotencyKey: crypto.randomUUID() })).toEqual({ ok: false, code: "not_found" });

    const created = await createRfqOrder(sql, { ...base, quantity: 10, idempotencyKey: crypto.randomUUID() });
    if (!created.ok) throw new Error("setup");
    const detail = await getOrderForBuyer(sql, { orderId: created.orderId, userId: buyer });
    expect(detail).toMatchObject({ unitPriceToman: 1800, subtotalToman: 18000, shippingFeeToman: 100, totalToman: 18100 }); // tier at 10

    expect((await payOrder(sql, provider, created.orderId, buyer)).outcome.outcome).toBe("payment_verified");
    expect(await orderStatus(sql, created.orderId)).toBe("paid"); // rfq has no group to wait for
    const [r] = await sql<{ status: string }[]>`SELECT status FROM buyer_requests WHERE id = ${requestId}`;
    const [o] = await sql<{ status: string }[]>`SELECT status FROM seller_offers WHERE id = ${offerId}`;
    expect(r?.status).toBe("converted_to_order");
    expect(o?.status).toBe("accepted");
    await sql.end();
  });

  it("database constraints: wrong totals, second verified payment, repeated refund reason, over-refund are all impossible", async () => {
    const sql = await getSql();
    const provider = new TestPaymentProvider(sql, "http://localhost:3000");
    const seller = await createSeller(sql);
    const gb = await createGroupBuy(sql, seller, { minTotal: 1, tiers: [{ minQuantity: 1, unitPriceToman: 1000 }] });
    const buyer = await createUser(sql);
    const order = await buyGroup(sql, gb, buyer, 2);
    const rejects = async (p: PromiseLike<unknown>) => {
      let failed = false;
      try {
        await p;
      } catch {
        failed = true;
      }
      expect(failed).toBe(true);
    };

    await rejects(sql`UPDATE orders SET total_toman = 1 WHERE id = ${order}`); // total != subtotal + shipping
    await rejects(sql`UPDATE orders SET subtotal_toman = 1 WHERE id = ${order}`);
    await rejects(sql`UPDATE orders SET status = 'teleported' WHERE id = ${order}`);

    const paid = await payOrder(sql, provider, order, buyer);
    await rejects(sql`INSERT INTO payments (order_id, provider, amount_toman, status) VALUES (${order}, 'test', 2000, 'verified')`); // 2nd verified
    await sql`INSERT INTO refunds (order_id, payment_id, amount_toman, reason) VALUES (${order}, ${paid.paymentId}, 100, 'admin') ON CONFLICT DO NOTHING`;
    await rejects(sql`INSERT INTO refunds (order_id, payment_id, amount_toman, reason) VALUES (${order}, ${paid.paymentId}, 100, 'admin')`); // same reason twice

    // The gateway itself refuses to refund more than was paid.
    const over = await provider.refund({ providerRef: paid.ref, amountToman: 999_999, refundId: crypto.randomUUID() });
    expect(over.status).toBe("failed");
    const id = crypto.randomUUID();
    expect(await provider.refund({ providerRef: paid.ref, amountToman: 500, refundId: id })).toMatchObject({ status: "succeeded" });
    expect(await provider.refund({ providerRef: paid.ref, amountToman: 500, refundId: id })).toMatchObject({ status: "succeeded" }); // idempotent retry
    const [sum] = await sql<{ total: number }[]>`SELECT COALESCE(SUM(amount_toman), 0)::int AS total FROM test_gateway_refunds WHERE ref = ${paid.ref}`;
    expect(sum?.total).toBe(500); // retried refund id counted once
    await sql.end();
  });
});
