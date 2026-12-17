import "server-only";
import type { Sql } from "@/db/client";

export const MAX_OPEN_TICKETS_PER_USER = 5;

export type CreateTicketResult = { ok: true; id: string } | { ok: false; code: "too_many" | "order_invalid" };

export async function createTicket(
  sql: Sql,
  input: { userId: string; category: string; subject: string; body: string; orderId: string | null; now: Date },
): Promise<CreateTicketResult> {
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`ticket:${input.userId}`}))`;
    const [open] = await tx<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM support_tickets WHERE user_id = ${input.userId} AND status IN ('open', 'in_progress')`;
    if ((open?.n ?? 0) >= MAX_OPEN_TICKETS_PER_USER) return { ok: false as const, code: "too_many" as const };

    if (input.orderId) {
      // The order must belong to this user, as buyer or as the seller of that order.
      const [o] = await tx<{ id: string }[]>`
        SELECT o.id FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
        WHERE o.id = ${input.orderId} AND (o.buyer_user_id = ${input.userId} OR sp.user_id = ${input.userId})`;
      if (!o) return { ok: false as const, code: "order_invalid" as const };
    }
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO support_tickets (user_id, order_id, category, subject, body, created_at, updated_at)
      VALUES (${input.userId}, ${input.orderId}, ${input.category}, ${input.subject}, ${input.body}, ${input.now}, ${input.now})
      RETURNING id`;
    if (!row) throw new Error("createTicket: no row");
    return { ok: true as const, id: row.id };
  });
}

export interface MyTicket {
  id: string;
  category: string;
  subject: string;
  status: string;
  answer: string | null;
  createdAt: Date;
}

export async function listMyTickets(sql: Sql, userId: string): Promise<MyTicket[]> {
  const rows = await sql<{ id: string; category: string; subject: string; status: string; resolution_note: string | null; created_at: Date }[]>`
    SELECT id, category, subject, status, resolution_note, created_at
    FROM support_tickets WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 20`;
  return rows.map((r) => ({ id: r.id, category: r.category, subject: r.subject, status: r.status, answer: r.resolution_note, createdAt: r.created_at }));
}

/** Orders the user can attach to a ticket (buyer or seller side), newest first. */
export async function listOrdersForTicket(sql: Sql, userId: string): Promise<{ id: string; code: string; item: string }[]> {
  const rows = await sql<{ id: string; public_code: string; item_title: string }[]>`
    SELECT o.id, o.public_code, o.item_title
    FROM orders o JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.buyer_user_id = ${userId} OR sp.user_id = ${userId}
    ORDER BY o.created_at DESC LIMIT 30`;
  return rows.map((r) => ({ id: r.id, code: r.public_code, item: r.item_title }));
}
