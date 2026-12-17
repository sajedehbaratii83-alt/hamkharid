import "server-only";
import type { Sql } from "@/db/client";

export interface BuyerSummary {
  openRequests: number;
  offersWaiting: number;
  activeOrders: number;
  groupBuysJoined: number;
}

export async function getBuyerSummary(sql: Sql, userId: string, now: Date): Promise<BuyerSummary> {
  const [r] = await sql<{ a: number; b: number; c: number; d: number }[]>`
    SELECT
      (SELECT COUNT(*)::int FROM buyer_requests WHERE buyer_user_id = ${userId} AND status IN ('open', 'offer_selected') AND expires_at > ${now}) AS a,
      (SELECT COUNT(*)::int FROM seller_offers o JOIN buyer_requests q ON q.id = o.request_id
        WHERE q.buyer_user_id = ${userId} AND q.status = 'open' AND o.status = 'submitted' AND o.expires_at > ${now}) AS b,
      (SELECT COUNT(*)::int FROM orders WHERE buyer_user_id = ${userId} AND status NOT IN ('completed', 'cancelled', 'refunded', 'expired')) AS c,
      (SELECT COUNT(*)::int FROM group_participants WHERE user_id = ${userId} AND status IN ('interested', 'confirmed')) AS d`;
  return { openRequests: r?.a ?? 0, offersWaiting: r?.b ?? 0, activeOrders: r?.c ?? 0, groupBuysJoined: r?.d ?? 0 };
}

export async function getBuyerProfile(sql: Sql, userId: string): Promise<{ displayName: string | null; defaultCity: string | null }> {
  const [r] = await sql<{ display_name: string | null; default_city: string | null }[]>`
    SELECT u.display_name, bp.default_city FROM users u LEFT JOIN buyer_profiles bp ON bp.user_id = u.id WHERE u.id = ${userId}`;
  return { displayName: r?.display_name ?? null, defaultCity: r?.default_city ?? null };
}

export async function updateBuyerProfile(
  sql: Sql,
  input: { userId: string; displayName: string | null; defaultCity: string | null; now: Date },
): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`UPDATE users SET display_name = ${input.displayName}, updated_at = ${input.now} WHERE id = ${input.userId}`;
    await tx`
      INSERT INTO buyer_profiles (user_id, default_city, created_at, updated_at)
      VALUES (${input.userId}, ${input.defaultCity}, ${input.now}, ${input.now})
      ON CONFLICT (user_id) DO UPDATE SET default_city = EXCLUDED.default_city, updated_at = EXCLUDED.updated_at`;
    await tx`
      INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id)
      VALUES (${input.userId}, 'profile.updated', 'user', ${input.userId})`;
  });
}

export async function countActiveSessions(sql: Sql, userId: string, now: Date): Promise<number> {
  const [r] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM sessions
    WHERE user_id = ${userId} AND revoked_at IS NULL AND absolute_expires_at > ${now} AND idle_expires_at > ${now}`;
  return r?.n ?? 0;
}
