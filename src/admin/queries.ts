import "server-only";
import type { Sql } from "@/db/client";
import { canRemoveRequest, isReportEntity, removalSupported, type ReportEntity, type ReportOutcome } from "@/domain/moderation";
import { insertNotification } from "@/notifications/queries";

export interface AdminCounts {
  pendingSellers: number;
  openReports: number;
  openTickets: number;
}

export async function getAdminCounts(sql: Sql): Promise<AdminCounts> {
  const [r] = await sql<{ s: number; r: number; t: number }[]>`
    SELECT
      (SELECT COUNT(*)::int FROM seller_profiles WHERE verification_status = 'pending') AS s,
      (SELECT COUNT(*)::int FROM content_reports WHERE status = 'open') AS r,
      (SELECT COUNT(*)::int FROM support_tickets WHERE status IN ('open', 'in_progress')) AS t`;
  return { pendingSellers: r?.s ?? 0, openReports: r?.r ?? 0, openTickets: r?.t ?? 0 };
}

// ---------------------------------------------------------------- reports

export interface ReportRow {
  id: string;
  entityType: ReportEntity;
  entityId: string;
  reason: string;
  details: string | null;
  createdAt: Date;
  entityTitle: string | null;
}

export async function listOpenReports(sql: Sql, limit = 50): Promise<ReportRow[]> {
  const rows = await sql<
    { id: string; entity_type: string; entity_id: string; reason: string; details: string | null; created_at: Date; entity_title: string | null }[]
  >`
    SELECT r.id, r.entity_type, r.entity_id, r.reason, r.details, r.created_at,
      COALESCE(
        (SELECT p.title FROM group_purchases g JOIN products p ON p.id = g.product_id WHERE r.entity_type = 'group_purchase' AND g.id = r.entity_id),
        (SELECT p.title FROM products p WHERE r.entity_type = 'product' AND p.id = r.entity_id),
        (SELECT s.store_name FROM seller_profiles s WHERE r.entity_type = 'seller' AND s.id = r.entity_id),
        (SELECT q.title FROM buyer_requests q WHERE r.entity_type = 'request' AND q.id = r.entity_id),
        (SELECT q.title FROM seller_offers o JOIN buyer_requests q ON q.id = o.request_id WHERE r.entity_type = 'offer' AND o.id = r.entity_id)
      ) AS entity_title
    FROM content_reports r
    WHERE r.status = 'open'
    ORDER BY r.created_at ASC
    LIMIT ${limit}`;
  return rows
    .filter((r) => isReportEntity(r.entity_type))
    .map((r) => ({
      id: r.id, entityType: r.entity_type as ReportEntity, entityId: r.entity_id, reason: r.reason,
      details: r.details, createdAt: r.created_at, entityTitle: r.entity_title,
    }));
}

export type ResolveReportResult =
  | { ok: true }
  | { ok: false; code: "not_found" | "removal_unsupported" | "cannot_remove" | "item_missing" };

/**
 * Close a report, optionally removing the reported item. "Remove" only hides the item and blocks NEW
 * purchases/offers; it never moves money (existing orders follow the normal lifecycle).
 * Everything happens in one transaction together with the audit row and the owner's notification.
 */
export async function resolveReport(
  sql: Sql,
  input: { reportId: string; reviewerUserId: string; outcome: ReportOutcome; note: string | null; now: Date },
): Promise<ResolveReportResult> {
  return sql.begin(async (tx) => {
    const [report] = await tx<{ id: string; entity_type: string; entity_id: string }[]>`
      SELECT id, entity_type, entity_id FROM content_reports WHERE id = ${input.reportId} AND status IN ('open', 'reviewing') FOR UPDATE`;
    if (!report || !isReportEntity(report.entity_type)) return { ok: false as const, code: "not_found" as const };
    const entity = report.entity_type;

    let ownerUserId: string | null = null;
    let itemTitle = "";

    if (input.outcome === "remove") {
      if (!removalSupported(entity)) return { ok: false as const, code: "removal_unsupported" as const };

      if (entity === "group_purchase" || entity === "product") {
        const [row] =
          entity === "group_purchase"
            ? await tx<{ product_id: string; title: string; user_id: string }[]>`
                SELECT p.id AS product_id, p.title, sp.user_id
                FROM group_purchases g JOIN products p ON p.id = g.product_id JOIN seller_profiles sp ON sp.id = p.seller_profile_id
                WHERE g.id = ${report.entity_id} FOR UPDATE OF p`
            : await tx<{ product_id: string; title: string; user_id: string }[]>`
                SELECT p.id AS product_id, p.title, sp.user_id
                FROM products p JOIN seller_profiles sp ON sp.id = p.seller_profile_id
                WHERE p.id = ${report.entity_id} FOR UPDATE OF p`;
        if (!row) return { ok: false as const, code: "item_missing" as const };
        await tx`UPDATE products SET status = 'removed', updated_at = ${input.now} WHERE id = ${row.product_id}`;
        ownerUserId = row.user_id;
        itemTitle = row.title;
      } else {
        const [row] = await tx<{ status: string; title: string; buyer_user_id: string }[]>`
          SELECT status, title, buyer_user_id FROM buyer_requests WHERE id = ${report.entity_id} FOR UPDATE`;
        if (!row) return { ok: false as const, code: "item_missing" as const };
        const [live] = await tx<{ n: number }[]>`
          SELECT COUNT(*)::int AS n FROM orders WHERE request_id = ${report.entity_id} AND status NOT IN ('cancelled', 'expired', 'refunded')`;
        if (!canRemoveRequest(row.status) || (live?.n ?? 0) > 0) return { ok: false as const, code: "cannot_remove" as const };
        // Clear the selection first (CHECK: a selected offer exists only while status is offer_selected/converted).
        await tx`
          UPDATE buyer_requests SET status = 'removed', selected_offer_id = NULL, closed_at = ${input.now}, updated_at = ${input.now}
          WHERE id = ${report.entity_id}`;
        await tx`UPDATE seller_offers SET status = 'rejected', updated_at = ${input.now} WHERE request_id = ${report.entity_id} AND status IN ('submitted', 'selected')`;
        ownerUserId = row.buyer_user_id;
        itemTitle = row.title;
      }
    }

    await tx`
      UPDATE content_reports
      SET status = ${input.outcome === "dismiss" ? "dismissed" : "actioned"}, reviewed_by = ${input.reviewerUserId},
          reviewed_at = ${input.now}, resolution_note = ${input.note}
      WHERE id = ${report.id}`;
    await tx`
      INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
      VALUES (${input.reviewerUserId}, ${`moderation.report_${input.outcome}`}, 'content_report', ${report.id},
              ${tx.json({ entityType: entity, entityId: report.entity_id })})`;
    if (ownerUserId) {
      await insertNotification(tx, { userId: ownerUserId, kind: "content_removed", params: { item: itemTitle }, link: "/support" });
    }
    return { ok: true as const };
  });
}

// ---------------------------------------------------------------- support tickets

export interface TicketRow {
  id: string;
  userId: string;
  userLabel: string;
  category: string;
  subject: string;
  body: string;
  status: string;
  orderCode: string | null;
  resolutionNote: string | null;
  createdAt: Date;
}

export async function listTickets(sql: Sql, input: { openOnly: boolean; limit?: number }): Promise<TicketRow[]> {
  const rows = await sql<
    {
      id: string; user_id: string; display_name: string | null; phone_e164: string; category: string; subject: string; body: string;
      status: string; public_code: string | null; resolution_note: string | null; created_at: Date;
    }[]
  >`
    SELECT t.id, t.user_id, u.display_name, u.phone_e164, t.category, t.subject, t.body, t.status, o.public_code, t.resolution_note, t.created_at
    FROM support_tickets t
    JOIN users u ON u.id = t.user_id
    LEFT JOIN orders o ON o.id = t.order_id
    ${input.openOnly ? sql`WHERE t.status IN ('open', 'in_progress')` : sql``}
    ORDER BY t.created_at ASC
    LIMIT ${input.limit ?? 50}`;
  return rows.map((r) => ({
    id: r.id, userId: r.user_id, userLabel: r.display_name ?? r.phone_e164, category: r.category, subject: r.subject, body: r.body,
    status: r.status, orderCode: r.public_code, resolutionNote: r.resolution_note, createdAt: r.created_at,
  }));
}

export async function updateTicket(
  sql: Sql,
  input: { ticketId: string; handlerUserId: string; status: "in_progress" | "resolved" | "closed"; note: string | null; statusLabel: string; now: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" }> {
  return sql.begin(async (tx) => {
    const [t] = await tx<{ id: string; user_id: string; subject: string }[]>`
      SELECT id, user_id, subject FROM support_tickets WHERE id = ${input.ticketId} FOR UPDATE`;
    if (!t) return { ok: false as const, code: "not_found" as const };
    await tx`
      UPDATE support_tickets
      SET status = ${input.status}, handled_by = ${input.handlerUserId}, resolution_note = ${input.note}, updated_at = ${input.now}
      WHERE id = ${t.id}`;
    await tx`
      INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
      VALUES (${input.handlerUserId}, 'support.ticket_updated', 'support_ticket', ${t.id}, ${tx.json({ status: input.status })})`;
    await insertNotification(tx, { userId: t.user_id, kind: "ticket_updated", params: { subject: t.subject, status: input.statusLabel }, link: "/support" });
    return { ok: true as const };
  });
}

// ---------------------------------------------------------------- audit log (read-only)

export interface AuditRow {
  id: string;
  occurredAt: Date;
  actorLabel: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
}

export const AUDIT_PAGE_SIZE = 50;

/** Keyset pagination: pass the smallest id of the previous page as `before`. */
export async function listAudit(sql: Sql, input: { before: string | null }): Promise<{ items: AuditRow[]; hasMore: boolean }> {
  const rows = await sql<
    { id: string; occurred_at: Date; display_name: string | null; actor_user_id: string | null; action: string; entity_type: string | null; entity_id: string | null }[]
  >`
    SELECT a.id::text AS id, a.occurred_at, u.display_name, a.actor_user_id, a.action, a.entity_type, a.entity_id
    FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
    ${input.before ? sql`WHERE a.id < ${input.before}::bigint` : sql``}
    ORDER BY a.id DESC
    LIMIT ${AUDIT_PAGE_SIZE + 1}`;
  return {
    hasMore: rows.length > AUDIT_PAGE_SIZE,
    items: rows.slice(0, AUDIT_PAGE_SIZE).map((r) => ({
      id: r.id, occurredAt: r.occurred_at, actorLabel: r.actor_user_id ? (r.display_name ?? r.actor_user_id.slice(0, 8)) : null,
      action: r.action, entityType: r.entity_type, entityId: r.entity_id,
    })),
  };
}
