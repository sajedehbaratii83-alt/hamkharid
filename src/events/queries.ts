import "server-only";
import type { Sql } from "@/db/client";
import type { ValidEvent } from "@/domain/events";

export const EVENT_RETENTION_DAYS = 180;

export async function recordEvent(sql: Sql, event: ValidEvent, userId: string | null): Promise<void> {
  await sql`
    INSERT INTO events (name, user_id, entity_type, entity_id, channel)
    VALUES (${event.name}, ${userId}, ${event.entityType}, ${event.entityId}, ${event.channel})`;
}

/** Counts per event name for the last N days (admin overview). */
export async function countEventsByName(sql: Sql, days: number, now: Date): Promise<{ name: string; count: number }[]> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const rows = await sql<{ name: string; n: number }[]>`
    SELECT name, COUNT(*)::int AS n FROM events WHERE created_at >= ${since} GROUP BY name ORDER BY n DESC`;
  return rows.map((r) => ({ name: r.name, count: r.n }));
}

export async function purgeOldEvents(sql: Sql, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - EVENT_RETENTION_DAYS * 86_400_000);
  const rows = await sql`DELETE FROM events WHERE created_at < ${cutoff} RETURNING id`;
  return rows.length;
}
