import "server-only";
import type { QueryRunner } from "@/db/client";
import { isInternalPath, sanitizeParams, type NotificationKind, type NotificationParams } from "@/domain/notification";

/** Anything that can run a query: the pool or a transaction. */
type Db = QueryRunner;

export interface NotificationRow {
  id: string;
  kind: string;
  params: NotificationParams;
  link: string | null;
  createdAt: Date;
  readAt: Date | null;
}

export const NOTIFICATIONS_PAGE_SIZE = 20;
export const NOTIFICATION_RETENTION_DAYS = 180;

/** Insert one notification. Params are sanitized and the link must be an internal path (else it is dropped). */
export async function insertNotification(
  db: Db,
  input: { userId: string; kind: NotificationKind; params?: Record<string, unknown>; link?: string | null },
): Promise<void> {
  const params = sanitizeParams(input.params ?? {});
  const link = input.link && isInternalPath(input.link) ? input.link : null;
  await db`
    INSERT INTO notifications (user_id, kind, params, link)
    VALUES (${input.userId}, ${input.kind}, ${db.json(params)}, ${link})`;
}

/**
 * Notifications are a convenience, never a reason to fail the real action (a shipped order must stay shipped
 * even if the notification insert fails). Use this wrapper outside transactions.
 */
export async function notifyBestEffort(
  db: Db,
  input: { userId: string; kind: NotificationKind; params?: Record<string, unknown>; link?: string | null },
): Promise<void> {
  try {
    await insertNotification(db, input);
  } catch (error) {
    console.error("[notify] failed:", error instanceof Error ? error.name : "unknown");
  }
}

export async function listNotifications(
  db: Db,
  input: { userId: string; page: number },
): Promise<{ items: NotificationRow[]; hasMore: boolean }> {
  const offset = Math.max(0, input.page - 1) * NOTIFICATIONS_PAGE_SIZE;
  const rows = await db<{ id: string; kind: string; params: NotificationParams; link: string | null; created_at: Date; read_at: Date | null }[]>`
    SELECT id, kind, params, link, created_at, read_at
    FROM notifications
    WHERE user_id = ${input.userId}
    ORDER BY created_at DESC, id DESC
    LIMIT ${NOTIFICATIONS_PAGE_SIZE + 1} OFFSET ${offset}`;
  return {
    hasMore: rows.length > NOTIFICATIONS_PAGE_SIZE,
    items: rows.slice(0, NOTIFICATIONS_PAGE_SIZE).map((r) => ({
      id: r.id,
      kind: r.kind,
      params: r.params,
      link: r.link,
      createdAt: r.created_at,
      readAt: r.read_at,
    })),
  };
}

export async function countUnread(db: Db, userId: string): Promise<number> {
  const [row] = await db<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = ${userId} AND read_at IS NULL`;
  return row?.n ?? 0;
}

/** Only the owner can mark their own notification (the user id is part of the WHERE clause). */
export async function markRead(db: Db, input: { userId: string; id: string; now: Date }): Promise<boolean> {
  const rows = await db`
    UPDATE notifications SET read_at = ${input.now}
    WHERE id = ${input.id} AND user_id = ${input.userId} AND read_at IS NULL
    RETURNING id`;
  return rows.length > 0;
}

export async function markAllRead(db: Db, input: { userId: string; now: Date }): Promise<number> {
  const rows = await db`UPDATE notifications SET read_at = ${input.now} WHERE user_id = ${input.userId} AND read_at IS NULL RETURNING id`;
  return rows.length;
}

/** Daily cleanup: old notifications are not kept forever (data minimization). */
export async function purgeOldNotifications(db: Db, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 86_400_000);
  const rows = await db`DELETE FROM notifications WHERE created_at < ${cutoff} RETURNING id`;
  return rows.length;
}

// ---------------------------------------------------------------- recipient lookups (for the action layer)

export async function getRequestOwner(db: Db, requestId: string): Promise<{ userId: string; title: string } | null> {
  const [r] = await db<{ buyer_user_id: string; title: string }[]>`SELECT buyer_user_id, title FROM buyer_requests WHERE id = ${requestId}`;
  return r ? { userId: r.buyer_user_id, title: r.title } : null;
}

export async function getOfferSeller(db: Db, offerId: string): Promise<{ userId: string; requestId: string; title: string } | null> {
  const [r] = await db<{ user_id: string; request_id: string; title: string }[]>`
    SELECT sp.user_id, o.request_id, q.title
    FROM seller_offers o
    JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    JOIN buyer_requests q ON q.id = o.request_id
    WHERE o.id = ${offerId}`;
  return r ? { userId: r.user_id, requestId: r.request_id, title: r.title } : null;
}

/** The selected offer's seller for a request (used when the buyer un-selects). */
export async function getSelectedOfferSeller(db: Db, requestId: string): Promise<{ userId: string; title: string } | null> {
  const [r] = await db<{ user_id: string; title: string }[]>`
    SELECT sp.user_id, q.title
    FROM buyer_requests q
    JOIN seller_offers o ON o.id = q.selected_offer_id
    JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE q.id = ${requestId}`;
  return r ? { userId: r.user_id, title: r.title } : null;
}

export async function getOrderParties(
  db: Db,
  orderId: string,
): Promise<{ buyerUserId: string; sellerUserId: string; code: string; item: string } | null> {
  const [r] = await db<{ buyer_user_id: string; seller_user_id: string; public_code: string; item_title: string }[]>`
    SELECT o.buyer_user_id, sp.user_id AS seller_user_id, o.public_code, o.item_title
    FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.id = ${orderId}`;
  return r ? { buyerUserId: r.buyer_user_id, sellerUserId: r.seller_user_id, code: r.public_code, item: r.item_title } : null;
}
