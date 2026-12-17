/**
 * PostgreSQL queries for the public marketplace. All values are passed as parameters
 * (never concatenated). Lists are paginated and fetched with one query (no N+1):
 * confirmed counts, first image and tiers come from LATERAL joins / subselects.
 *
 * "Public" rules applied everywhere:
 *   - only verified sellers, only active products
 *   - demo data is hidden unless includeDemo is true (never true in production)
 */
import type postgres from "postgres";
import { mapDetailRow, mapSummaryRow, type DetailRow, type SummaryRow } from "./mappers";
import type { SortOption } from "./params";
import type { Category, GroupBuyDetail, GroupBuySummary, Participation, StoreInfo } from "./types";

type Sql = postgres.Sql;

export interface ListFilters {
  now: Date;
  /** "%token%" patterns from searchPatterns(). All must match. */
  patterns: string[];
  categorySlug: string | null;
  sellerSlug?: string | null;
  excludeId?: string | null;
  freeShipping: boolean;
  sort: SortOption;
  limit: number;
  offset: number;
  includeDemo: boolean;
}

function fromClause(sql: Sql) {
  return sql`
    FROM group_purchases gp
    JOIN products p ON p.id = gp.product_id
    JOIN seller_profiles sp ON sp.id = p.seller_profile_id
    JOIN categories c ON c.id = p.category_id`;
}

function whereClause(sql: Sql, f: ListFilters) {
  const token = (pattern: string | undefined) => (pattern ? sql`AND p.search_text ILIKE ${pattern}` : sql``);
  return sql`
    WHERE gp.status IN ('active', 'threshold_reached')
      AND gp.starts_at <= ${f.now}
      AND gp.ends_at > ${f.now}
      AND p.status = 'active'
      AND sp.verification_status = 'verified'
      ${f.includeDemo ? sql`` : sql`AND gp.is_demo = false`}
      ${f.categorySlug ? sql`AND c.slug = ${f.categorySlug}` : sql``}
      ${f.sellerSlug ? sql`AND sp.slug = ${f.sellerSlug}` : sql``}
      ${f.excludeId ? sql`AND gp.id <> ${f.excludeId}` : sql``}
      ${f.freeShipping ? sql`AND gp.shipping_fee_toman = 0` : sql``}
      ${token(f.patterns[0])}
      ${token(f.patterns[1])}
      ${token(f.patterns[2])}
      ${token(f.patterns[3])}`;
}

function orderClause(sql: Sql, sort: SortOption) {
  switch (sort) {
    case "newest":
      return sql`ORDER BY gp.starts_at DESC, gp.id`;
    case "most_progress":
      return sql`ORDER BY (COALESCE(conf.confirmed_qty, 0)::numeric / gp.min_total_quantity) DESC, gp.ends_at ASC, gp.id`;
    case "price_asc":
      return sql`ORDER BY current_price ASC, gp.id`;
    case "price_desc":
      return sql`ORDER BY current_price DESC, gp.id`;
    default:
      return sql`ORDER BY gp.ends_at ASC, gp.id`;
  }
}

/** Per-row aggregates. One index lookup per row: no N+1 from the application. */
function lateralJoins(sql: Sql) {
  return sql`
    LEFT JOIN LATERAL (
      SELECT
        COALESCE(SUM(x.quantity) FILTER (WHERE x.status = 'confirmed'), 0)::int  AS confirmed_qty,
        (COUNT(*) FILTER (WHERE x.status = 'confirmed'))::int                    AS confirmed_buyers,
        COALESCE(SUM(x.quantity) FILTER (WHERE x.status = 'interested'), 0)::int AS interested_qty,
        (COUNT(*) FILTER (WHERE x.status = 'interested'))::int                   AS interested_buyers
      FROM group_participants x
      WHERE x.group_purchase_id = gp.id
    ) conf ON true
    LEFT JOIN LATERAL (
      SELECT m.url, m.alt_text
      FROM product_media m
      WHERE m.product_id = p.id
      ORDER BY m.sort_order, m.id
      LIMIT 1
    ) img ON true`;
}

function summaryColumns(sql: Sql) {
  return sql`
    gp.id, p.title, p.brand,
    c.name_fa AS category_name, c.slug AS category_slug,
    sp.store_name AS seller_name, sp.slug AS seller_slug,
    img.url AS image_url, img.alt_text AS image_alt,
    gp.status, gp.min_total_quantity, gp.max_total_quantity,
    COALESCE(conf.confirmed_qty, 0) AS confirmed_qty,
    COALESCE(conf.confirmed_buyers, 0) AS confirmed_buyers,
    (
      SELECT COALESCE(
        json_agg(json_build_object('minQuantity', t.min_quantity, 'unitPriceToman', t.unit_price_toman) ORDER BY t.min_quantity),
        '[]'::json)
      FROM group_price_tiers t WHERE t.group_purchase_id = gp.id
    ) AS tiers,
    COALESCE((
      SELECT t.unit_price_toman FROM group_price_tiers t
      WHERE t.group_purchase_id = gp.id AND t.min_quantity <= GREATEST(COALESCE(conf.confirmed_qty, 0), 1)
      ORDER BY t.min_quantity DESC LIMIT 1
    ), 0) AS current_price,
    gp.reference_price_toman, gp.shipping_fee_toman, gp.starts_at, gp.ends_at, gp.is_demo`;
}

export async function listGroupBuys(
  sql: Sql,
  filters: ListFilters,
): Promise<{ items: GroupBuySummary[]; total: number }> {
  const [rows, counts] = await Promise.all([
    sql<SummaryRow[]>`
      SELECT ${summaryColumns(sql)}
      ${fromClause(sql)}
      ${lateralJoins(sql)}
      ${whereClause(sql, filters)}
      ${orderClause(sql, filters.sort)}
      LIMIT ${filters.limit} OFFSET ${filters.offset}`,
    sql<{ total: number }[]>`
      SELECT COUNT(*)::int AS total
      ${fromClause(sql)}
      ${whereClause(sql, filters)}`,
  ]);
  return {
    items: rows.map((row) => mapSummaryRow(row, filters.now)),
    total: counts[0]?.total ?? 0,
  };
}

export async function getGroupBuyDetail(
  sql: Sql,
  id: string,
  now: Date,
  includeDemo: boolean,
): Promise<GroupBuyDetail | null> {
  const rows = await sql<DetailRow[]>`
    SELECT ${summaryColumns(sql)},
      p.model, p.description, p.specs, p.warranty_months,
      (
        SELECT COALESCE(
          json_agg(json_build_object('url', m.url, 'alt', m.alt_text, 'width', m.width, 'height', m.height) ORDER BY m.sort_order, m.id),
          '[]'::json)
        FROM product_media m WHERE m.product_id = p.id
      ) AS media,
      gp.min_per_buyer, gp.max_per_buyer, gp.delivery_days_min, gp.delivery_days_max, gp.coverage,
      COALESCE(conf.interested_qty, 0) AS interested_qty,
      COALESCE(conf.interested_buyers, 0) AS interested_buyers,
      sp.city AS seller_city, sp.description AS seller_description, sp.created_at AS seller_since
    ${fromClause(sql)}
    ${lateralJoins(sql)}
    WHERE gp.id = ${id}
      AND gp.status <> 'draft'
      AND p.status IN ('active', 'archived')
      AND sp.verification_status = 'verified'
      ${includeDemo ? sql`` : sql`AND gp.is_demo = false`}
    LIMIT 1`;
  const row = rows[0];
  return row ? mapDetailRow(row, now) : null;
}

export async function listCategories(sql: Sql): Promise<Category[]> {
  const rows = await sql<{ slug: string; name_fa: string }[]>`
    SELECT slug, name_fa FROM categories WHERE is_active = true AND parent_id IS NULL ORDER BY sort_order, name_fa`;
  return rows.map((r) => ({ slug: r.slug, name: r.name_fa }));
}

export async function getStore(sql: Sql, slug: string): Promise<StoreInfo | null> {
  const rows = await sql<
    { id: string; store_name: string; slug: string; city: string | null; description: string | null; created_at: Date }[]
  >`
    SELECT id, store_name, slug, city, description, created_at
    FROM seller_profiles
    WHERE slug = ${slug} AND verification_status = 'verified'
    LIMIT 1`;
  const r = rows[0];
  return r
    ? { id: r.id, name: r.store_name, slug: r.slug, city: r.city, description: r.description, memberSince: r.created_at }
    : null;
}

// ------------------------------------------------------------------ interest (non-binding)

export interface InterestContext {
  status: GroupBuySummary["status"];
  startsAt: Date;
  endsAt: Date;
  minTotalQuantity: number;
  maxTotalQuantity: number | null;
  minPerBuyer: number;
  maxPerBuyer: number | null;
  confirmedQuantity: number;
  sellerUserId: string;
}

export async function getInterestContext(sql: Sql, id: string, includeDemo: boolean): Promise<InterestContext | null> {
  const rows = await sql<
    {
      status: GroupBuySummary["status"];
      starts_at: Date;
      ends_at: Date;
      min_total_quantity: number;
      max_total_quantity: number | null;
      min_per_buyer: number;
      max_per_buyer: number | null;
      confirmed_qty: number;
      seller_user_id: string;
    }[]
  >`
    SELECT gp.status, gp.starts_at, gp.ends_at, gp.min_total_quantity, gp.max_total_quantity,
           gp.min_per_buyer, gp.max_per_buyer, sp.user_id AS seller_user_id,
           COALESCE(conf.confirmed_qty, 0) AS confirmed_qty
    ${fromClause(sql)}
    ${lateralJoins(sql)}
    WHERE gp.id = ${id}
      AND gp.status <> 'draft'
      AND p.status = 'active'
      AND sp.verification_status = 'verified'
      ${includeDemo ? sql`` : sql`AND gp.is_demo = false`}
    LIMIT 1`;
  const r = rows[0];
  return r
    ? {
        status: r.status,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        minTotalQuantity: r.min_total_quantity,
        maxTotalQuantity: r.max_total_quantity,
        minPerBuyer: r.min_per_buyer,
        maxPerBuyer: r.max_per_buyer,
        confirmedQuantity: r.confirmed_qty,
        sellerUserId: r.seller_user_id,
      }
    : null;
}

export async function getParticipation(sql: Sql, groupBuyId: string, userId: string): Promise<Participation | null> {
  const rows = await sql<{ status: Participation["status"]; quantity: number }[]>`
    SELECT status, quantity FROM group_participants
    WHERE group_purchase_id = ${groupBuyId} AND user_id = ${userId}`;
  const r = rows[0];
  return r ? { status: r.status, quantity: r.quantity } : null;
}

/**
 * Register or update NON-BINDING interest. A confirmed participation is never touched
 * (the WHERE on the conflict branch), so this can never downgrade a confirmed order.
 */
export async function upsertInterest(
  sql: Sql,
  input: { groupBuyId: string; userId: string; quantity: number; now: Date },
): Promise<"saved" | "already_confirmed"> {
  const rows = await sql`
    INSERT INTO group_participants (group_purchase_id, user_id, quantity, status, created_at, updated_at)
    VALUES (${input.groupBuyId}, ${input.userId}, ${input.quantity}, 'interested', ${input.now}, ${input.now})
    ON CONFLICT (group_purchase_id, user_id) DO UPDATE
      SET quantity = EXCLUDED.quantity, status = 'interested', updated_at = EXCLUDED.updated_at
      WHERE group_participants.status IN ('interested', 'withdrawn')
    RETURNING id`;
  return rows.length > 0 ? "saved" : "already_confirmed";
}

export async function withdrawInterest(
  sql: Sql,
  input: { groupBuyId: string; userId: string; now: Date },
): Promise<boolean> {
  const rows = await sql`
    UPDATE group_participants SET status = 'withdrawn', updated_at = ${input.now}
    WHERE group_purchase_id = ${input.groupBuyId} AND user_id = ${input.userId} AND status = 'interested'
    RETURNING id`;
  return rows.length > 0;
}

// ------------------------------------------------------------------ scheduled settlement

/**
 * Persist the final status of groups whose deadline has passed:
 * confirmed >= threshold -> closed_successful, otherwise expired_failed.
 * Idempotent (only touches active/threshold_reached rows). Returns what changed.
 * NOTE: this only changes the status. Refund/payment consequences arrive with the
 * payment rules (Phase 5) once the owner approves them.
 */
export async function settleExpiredGroupBuys(
  sql: Sql,
  now: Date,
): Promise<{ id: string; status: "closed_successful" | "expired_failed" }[]> {
  const rows = await sql<{ id: string; status: "closed_successful" | "expired_failed" }[]>`
    WITH due AS (
      SELECT gp.id, gp.min_total_quantity,
        COALESCE((
          SELECT SUM(x.quantity) FROM group_participants x
          WHERE x.group_purchase_id = gp.id AND x.status = 'confirmed'
        ), 0) AS qty
      FROM group_purchases gp
      WHERE gp.status IN ('active', 'threshold_reached') AND gp.ends_at <= ${now}
    )
    UPDATE group_purchases g
    SET status = CASE WHEN due.qty >= due.min_total_quantity THEN 'closed_successful' ELSE 'expired_failed' END,
        closed_at = ${now},
        updated_at = ${now}
    FROM due
    WHERE g.id = due.id AND g.status IN ('active', 'threshold_reached')
    RETURNING g.id, g.status`;
  return rows.map((r) => ({ id: r.id, status: r.status }));
}
