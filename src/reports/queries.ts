import "server-only";
import type { Sql } from "@/db/client";
import type { ReportEntity, ReportReason } from "@/domain/moderation";

export type CreateReportResult = { ok: true } | { ok: false; code: "not_found" | "duplicate" };

/**
 * A logged-in user reports a PUBLIC item (a visible group buy or an open request). The item must exist,
 * and one live report per user per item is enforced by a unique index (so a second click is a no-op).
 */
export async function createReport(
  sql: Sql,
  input: { userId: string; entityType: Extract<ReportEntity, "group_purchase" | "request">; entityId: string; reason: ReportReason; details: string | null },
): Promise<CreateReportResult> {
  const exists =
    input.entityType === "group_purchase"
      ? await sql`SELECT 1 FROM group_purchases g JOIN products p ON p.id = g.product_id WHERE g.id = ${input.entityId} AND g.status <> 'draft' AND p.status = 'active'`
      : await sql`SELECT 1 FROM buyer_requests WHERE id = ${input.entityId} AND status IN ('open', 'offer_selected')`;
  if (exists.length === 0) return { ok: false, code: "not_found" };

  const rows = await sql`
    INSERT INTO content_reports (reporter_user_id, entity_type, entity_id, reason, details)
    VALUES (${input.userId}, ${input.entityType}, ${input.entityId}, ${input.reason}, ${input.details})
    ON CONFLICT (reporter_user_id, entity_type, entity_id) WHERE status IN ('open', 'reviewing') AND reporter_user_id IS NOT NULL
    DO NOTHING
    RETURNING id`;
  return rows.length > 0 ? { ok: true } : { ok: false, code: "duplicate" };
}
