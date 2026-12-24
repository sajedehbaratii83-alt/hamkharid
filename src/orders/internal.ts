/** Shared helpers for order commands. They must be called INSIDE a transaction. */
import type postgres from "postgres";
import { canTransitionOrder, type OrderStatus } from "../domain/order";
import { canTransition } from "../domain/group-buy";

/** Pool or transaction (see QueryRunner in db/client.ts). */
export type Db = postgres.ISql;
export type ActorRole = "buyer" | "seller" | "system";

export async function addOrderEvent(
  tx: Db,
  e: { orderId: string; at: Date; actorUserId: string | null; actorRole: ActorRole; from: OrderStatus | null; to: OrderStatus; note?: string | null },
): Promise<void> {
  await tx`
    INSERT INTO order_events (order_id, occurred_at, actor_user_id, actor_role, from_status, to_status, note)
    VALUES (${e.orderId}, ${e.at}, ${e.actorUserId}, ${e.actorRole}, ${e.from}, ${e.to}, ${e.note ?? null})`;
}

/**
 * Move an order from one status to another. The state machine is enforced in code (throws on an
 * illegal transition) AND in SQL (the UPDATE only matches when the order is still in `from`), so two
 * concurrent callers can never both succeed. Returns false when the order was no longer in `from`.
 */
export async function moveOrder(
  tx: Db,
  o: {
    orderId: string;
    from: OrderStatus;
    to: OrderStatus;
    now: Date;
    actorUserId: string | null;
    actorRole: ActorRole;
    note?: string | null;
    cancelledBy?: "buyer" | "seller" | "system" | null;
    cancelReason?: string | null;
  },
): Promise<boolean> {
  if (!canTransitionOrder(o.from, o.to)) throw new Error(`Illegal order transition ${o.from} -> ${o.to}`);
  const rows = await tx`
    UPDATE orders SET
      status = ${o.to}::text,
      updated_at = ${o.now},
      paid_at = CASE WHEN ${o.to}::text IN ('awaiting_group', 'paid') AND paid_at IS NULL THEN ${o.now} ELSE paid_at END,
      shipped_at = CASE WHEN ${o.to}::text = 'shipped' THEN ${o.now} ELSE shipped_at END,
      delivered_at = CASE WHEN ${o.to}::text = 'delivered' THEN ${o.now} ELSE delivered_at END,
      completed_at = CASE WHEN ${o.to}::text = 'completed' THEN ${o.now} ELSE completed_at END,
      cancelled_at = CASE WHEN ${o.to}::text IN ('cancelled', 'refund_pending', 'expired') AND cancelled_at IS NULL THEN ${o.now} ELSE cancelled_at END,
      cancelled_by = COALESCE(${o.cancelledBy ?? null}::text, cancelled_by),
      cancel_reason = COALESCE(${o.cancelReason ?? null}::text, cancel_reason)
    WHERE id = ${o.orderId} AND status = ${o.from}
    RETURNING id`;
  if (rows.length === 0) return false;
  await addOrderEvent(tx, { orderId: o.orderId, at: o.now, actorUserId: o.actorUserId, actorRole: o.actorRole, from: o.from, to: o.to, note: o.note });
  return true;
}

/** Mirror an order into group_participants so existing group pages (confirmed counts) stay correct. */
export async function setParticipant(
  tx: Db,
  p: { groupBuyId: string; userId: string; quantity: number; status: "confirmed" | "withdrawn"; now: Date },
): Promise<void> {
  await tx`
    INSERT INTO group_participants (group_purchase_id, user_id, quantity, status, confirmed_at, created_at, updated_at)
    VALUES (${p.groupBuyId}, ${p.userId}, ${p.quantity}, ${p.status}, ${p.status === "confirmed" ? p.now : null}, ${p.now}, ${p.now})
    ON CONFLICT (group_purchase_id, user_id) DO UPDATE SET
      quantity = EXCLUDED.quantity,
      status = EXCLUDED.status,
      confirmed_at = CASE WHEN EXCLUDED.status = 'confirmed' THEN EXCLUDED.updated_at ELSE group_participants.confirmed_at END,
      updated_at = EXCLUDED.updated_at`;
}

/**
 * Recompute the stored status of an OPEN group from its confirmed (paid) orders:
 * active <-> threshold_reached. Closed/cancelled groups are never touched here.
 */
export async function syncGroupStatus(tx: Db, groupBuyId: string, now: Date): Promise<void> {
  const rows = await tx<{ status: "active" | "threshold_reached" | string; min_total_quantity: number; confirmed: number }[]>`
    SELECT gp.status, gp.min_total_quantity,
      COALESCE((SELECT SUM(o.quantity) FROM orders o
                WHERE o.group_purchase_id = gp.id
                  AND o.status IN ('awaiting_group', 'paid', 'processing', 'shipped', 'delivered', 'completed')), 0)::int AS confirmed
    FROM group_purchases gp WHERE gp.id = ${groupBuyId} FOR UPDATE`;
  const row = rows[0];
  if (!row) return;
  const reached = row.confirmed >= row.min_total_quantity;
  if (row.status === "active" && reached && canTransition("active", "threshold_reached")) {
    await tx`UPDATE group_purchases SET status = 'threshold_reached', updated_at = ${now} WHERE id = ${groupBuyId}`;
  } else if (row.status === "threshold_reached" && !reached && canTransition("threshold_reached", "active")) {
    await tx`UPDATE group_purchases SET status = 'active', updated_at = ${now} WHERE id = ${groupBuyId}`;
  }
}
