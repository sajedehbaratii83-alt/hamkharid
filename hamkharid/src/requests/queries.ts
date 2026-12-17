/**
 * PostgreSQL queries for buyer requests, seller offers and demand supporters.
 *
 * Authorization is enforced IN SQL as well as in the callers (defense in depth / BOLA):
 *  - every owner action is scoped by buyer_user_id,
 *  - every seller action is scoped by seller_profile_id,
 *  - offers are only ever returned to the request owner or to the seller who made them,
 *  - state changes run in a transaction with the request row locked (FOR UPDATE), so a
 *    selection, an edit and a withdrawal on the same request cannot interleave.
 */
import type postgres from "postgres";
import { evaluateOffer, canCancelRequest, checkSelectOffer, demandQuantity, isRequestOpen, requestEditPolicy, type LockableField, type RequestStatus, type SelectRefusal } from "../domain/request";
import type { OfferInput, RequestInput } from "../domain/request.schema";
import { buildSearchText } from "../marketplace/params";
import {
  mapMyRequestRow,
  mapOfferRow,
  mapRequestDetailRow,
  mapRequestRow,
  type MyRequestDbRow,
  type OfferRow,
  type RequestDetailRow,
  type RequestRow,
} from "./mappers";
import type { RequestSort } from "./params";
import type { MyOfferRow, MyRequestRow, OfferView, RequestDetail, RequestSummary, SellerIdentity } from "./types";

type Sql = postgres.Sql;
const DAY = 24 * 3600 * 1000;

// ------------------------------------------------------------------ shared fragments

function laterals(sql: Sql, now: Date) {
  return sql`
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(s.quantity), 0)::int AS qty, COUNT(*)::int AS cnt
      FROM request_supporters s
      WHERE s.request_id = r.id AND s.status = 'active'
    ) sup ON true
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS cnt
      FROM seller_offers o
      WHERE o.request_id = r.id
        AND (o.status = 'selected' OR (o.status = 'submitted' AND o.expires_at > ${now}))
    ) off ON true`;
}

function requestColumns(sql: Sql, viewerSellerId: string | null) {
  return sql`
    r.id, r.title, c.name_fa AS category_name, c.slug AS category_slug, r.brand, r.quantity, r.unit,
    r.target_unit_price_toman, r.max_unit_price_toman, r.delivery_city, r.needed_within_days, r.urgency,
    r.status, r.expires_at, r.created_at,
    COALESCE(sup.qty, 0) AS supporter_qty, COALESCE(sup.cnt, 0) AS supporter_count,
    COALESCE(off.cnt, 0) AS active_offer_count,
    ${
      viewerSellerId
        ? sql`(SELECT o2.status FROM seller_offers o2 WHERE o2.request_id = r.id AND o2.seller_profile_id = ${viewerSellerId})`
        : sql`NULL::text`
    } AS my_offer_status,
    r.is_demo`;
}

// ------------------------------------------------------------------ public listing

export interface RequestListFilters {
  now: Date;
  patterns: string[];
  categorySlug: string | null;
  city: string | null;
  sort: RequestSort;
  limit: number;
  offset: number;
  includeDemo: boolean;
  /** Set when the viewer is a seller: adds "my offer status" to each row. */
  viewerSellerId: string | null;
}

function listWhere(sql: Sql, f: RequestListFilters) {
  const token = (p: string | undefined) => (p ? sql`AND r.search_text ILIKE ${p}` : sql``);
  return sql`
    WHERE r.status = 'open' AND r.expires_at > ${f.now}
      ${f.includeDemo ? sql`` : sql`AND r.is_demo = false`}
      ${f.categorySlug ? sql`AND c.slug = ${f.categorySlug}` : sql``}
      ${f.city ? sql`AND r.delivery_city = ${f.city}` : sql``}
      ${token(f.patterns[0])}
      ${token(f.patterns[1])}
      ${token(f.patterns[2])}
      ${token(f.patterns[3])}`;
}

function listOrder(sql: Sql, sort: RequestSort) {
  switch (sort) {
    case "ending_soon":
      return sql`ORDER BY r.expires_at ASC, r.id`;
    case "most_demand":
      return sql`ORDER BY (r.quantity + COALESCE(sup.qty, 0)) DESC, r.created_at DESC, r.id`;
    default:
      return sql`ORDER BY r.created_at DESC, r.id`;
  }
}

/** Open requests visible to everyone. Contains NO buyer identity and only the NUMBER of offers. */
export async function listOpenRequests(sql: Sql, f: RequestListFilters): Promise<{ items: RequestSummary[]; total: number }> {
  const [rows, counts] = await Promise.all([
    sql<RequestRow[]>`
      SELECT ${requestColumns(sql, f.viewerSellerId)}
      FROM buyer_requests r
      JOIN categories c ON c.id = r.category_id
      ${laterals(sql, f.now)}
      ${listWhere(sql, f)}
      ${listOrder(sql, f.sort)}
      LIMIT ${f.limit} OFFSET ${f.offset}`,
    sql<{ total: number }[]>`
      SELECT COUNT(*)::int AS total
      FROM buyer_requests r
      JOIN categories c ON c.id = r.category_id
      ${listWhere(sql, f)}`,
  ]);
  return { items: rows.map((r) => mapRequestRow(r, f.now)), total: counts[0]?.total ?? 0 };
}

// ------------------------------------------------------------------ detail

/**
 * A request is public while open / selected / expired / converted. Cancelled requests are visible
 * only to their owner; removed ones to nobody (moderation).
 */
export async function getRequestDetail(
  sql: Sql,
  input: { id: string; now: Date; includeDemo: boolean; viewerUserId: string | null; viewerSellerId: string | null },
): Promise<RequestDetail | null> {
  const rows = await sql<RequestDetailRow[]>`
    SELECT ${requestColumns(sql, input.viewerSellerId)},
      r.model, r.reference_url, r.description, r.notes, r.flexible_quantity, r.price_negotiable,
      r.delivery_method, r.buyer_user_id, r.selected_offer_id, r.closed_at
    FROM buyer_requests r
    JOIN categories c ON c.id = r.category_id
    ${laterals(sql, input.now)}
    WHERE r.id = ${input.id}
      AND r.status <> 'removed'
      AND (r.status <> 'cancelled' OR r.buyer_user_id = ${input.viewerUserId}::uuid)
      ${input.includeDemo ? sql`` : sql`AND r.is_demo = false`}
    LIMIT 1`;
  const row = rows[0];
  return row ? mapRequestDetailRow(row, input.now) : null;
}

const offerColumns = (sql: Sql) => sql`
  o.id, o.request_id, o.seller_profile_id, sp.store_name AS seller_name, sp.slug AS seller_slug,
  sp.city AS seller_city, sp.created_at AS seller_since,
  o.min_quantity, o.available_quantity,
  (SELECT COALESCE(json_agg(json_build_object('minQuantity', t.min_quantity, 'unitPriceToman', t.unit_price_toman) ORDER BY t.min_quantity), '[]'::json)
     FROM offer_price_tiers t WHERE t.offer_id = o.id) AS tiers,
  o.shipping_fee_toman, o.delivery_days, o.warranty_months, o.terms, o.status, o.version,
  o.expires_at, o.created_at, o.updated_at,
  (r.selected_offer_id = o.id) AS is_selected`;

/**
 * All live offers on a request, for its OWNER only: the query itself joins on buyer_user_id,
 * so calling it with someone else's user id returns nothing.
 */
export async function listOffersForOwner(
  sql: Sql,
  input: { requestId: string; ownerUserId: string; now: Date },
): Promise<OfferView[]> {
  const rows = await sql<OfferRow[]>`
    SELECT ${offerColumns(sql)}
    FROM seller_offers o
    JOIN buyer_requests r ON r.id = o.request_id AND r.buyer_user_id = ${input.ownerUserId}
    JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.request_id = ${input.requestId}
      AND (o.status = 'selected' OR (o.status = 'submitted' AND o.expires_at > ${input.now}))
    ORDER BY o.created_at`;
  return rows.map(mapOfferRow);
}

/** The seller's own offer on a request (any status), scoped by seller profile. */
export async function getOwnOffer(sql: Sql, input: { requestId: string; sellerProfileId: string }): Promise<OfferView | null> {
  const rows = await sql<OfferRow[]>`
    SELECT ${offerColumns(sql)}
    FROM seller_offers o
    JOIN buyer_requests r ON r.id = o.request_id
    JOIN seller_profiles sp ON sp.id = o.seller_profile_id
    WHERE o.request_id = ${input.requestId} AND o.seller_profile_id = ${input.sellerProfileId}
    LIMIT 1`;
  return rows[0] ? mapOfferRow(rows[0]) : null;
}

export async function getSellerIdentity(sql: Sql, userId: string): Promise<SellerIdentity | null> {
  const rows = await sql<{ id: string; verification_status: string; has_role: boolean }[]>`
    SELECT sp.id, sp.verification_status,
           EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = sp.user_id AND ur.role = 'seller') AS has_role
    FROM seller_profiles sp
    WHERE sp.user_id = ${userId}
    LIMIT 1`;
  const r = rows[0];
  return r ? { sellerProfileId: r.id, verified: r.verification_status === "verified", hasSellerRole: r.has_role } : null;
}

export async function getMySupport(sql: Sql, input: { requestId: string; userId: string }) {
  const rows = await sql<{ quantity: number }[]>`
    SELECT quantity FROM request_supporters
    WHERE request_id = ${input.requestId} AND user_id = ${input.userId} AND status = 'active'`;
  return rows[0] ? { quantity: rows[0].quantity } : null;
}

export async function listMyRequests(sql: Sql, input: { userId: string; now: Date }): Promise<MyRequestRow[]> {
  const rows = await sql<MyRequestDbRow[]>`
    SELECT r.id, r.title, r.status, r.quantity, r.unit, r.expires_at, r.created_at,
           COALESCE(off.cnt, 0) AS active_offer_count, COALESCE(sup.qty, 0) AS supporter_qty
    FROM buyer_requests r
    ${laterals(sql, input.now)}
    WHERE r.buyer_user_id = ${input.userId} AND r.status <> 'removed'
    ORDER BY r.created_at DESC
    LIMIT 100`;
  return rows.map((r) => mapMyRequestRow(r, input.now));
}

export async function listMyOffers(sql: Sql, input: { sellerProfileId: string }): Promise<MyOfferRow[]> {
  const rows = await sql<
    {
      offer_id: string;
      request_id: string;
      request_title: string;
      request_status: RequestStatus;
      status: MyOfferRow["status"];
      is_selected: boolean;
      expires_at: Date;
      updated_at: Date;
    }[]
  >`
    SELECT o.id AS offer_id, o.request_id, r.title AS request_title, r.status AS request_status, o.status,
           (r.selected_offer_id = o.id) AS is_selected, o.expires_at, o.updated_at
    FROM seller_offers o
    JOIN buyer_requests r ON r.id = o.request_id
    WHERE o.seller_profile_id = ${input.sellerProfileId} AND r.status <> 'removed'
    ORDER BY o.updated_at DESC
    LIMIT 100`;
  return rows.map((r) => ({
    offerId: r.offer_id,
    requestId: r.request_id,
    requestTitle: r.request_title,
    requestStatus: r.request_status,
    status: r.status,
    isSelected: r.is_selected,
    expiresAt: r.expires_at,
    updatedAt: r.updated_at,
  }));
}

// ------------------------------------------------------------------ owner commands

export async function createRequest(
  sql: Sql,
  input: { userId: string; data: RequestInput; now: Date; maxOpen: number; isDemo?: boolean },
): Promise<{ ok: true; id: string } | { ok: false; code: "too_many_open" | "category_invalid" }> {
  return sql.begin(async (tx) => {
    const [category] = await tx<{ id: string; name_fa: string }[]>`
      SELECT id, name_fa FROM categories WHERE slug = ${input.data.categorySlug} AND is_active = true`;
    if (!category) return { ok: false as const, code: "category_invalid" as const };

    // Serialize this user's creations so the "max open" check cannot be raced.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`create_request:${input.userId}`}))`;
    const [open] = await tx<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM buyer_requests
      WHERE buyer_user_id = ${input.userId} AND status IN ('open', 'offer_selected') AND is_demo = false`;
    if ((open?.n ?? 0) >= input.maxOpen) return { ok: false as const, code: "too_many_open" as const };

    const d = input.data;
    const expiresAt = new Date(input.now.getTime() + d.expiresInDays * DAY);
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO buyer_requests
        (buyer_user_id, category_id, title, brand, model, reference_url, description, notes, quantity, unit,
         flexible_quantity, target_unit_price_toman, max_unit_price_toman, price_negotiable, delivery_city,
         delivery_method, needed_within_days, urgency, search_text, expires_at, is_demo, created_at, updated_at)
      VALUES
        (${input.userId}, ${category.id}, ${d.title}, ${d.brand}, ${d.model}, ${d.referenceUrl}, ${d.description}, ${d.notes},
         ${d.quantity}, ${d.unit}, ${d.flexibleQuantity}, ${d.targetUnitPriceToman}, ${d.maxUnitPriceToman},
         ${d.priceNegotiable}, ${d.deliveryCity}, ${d.deliveryMethod}, ${d.neededWithinDays}, ${d.urgency},
         ${buildSearchText([d.title, d.brand, d.model, category.name_fa])}, ${expiresAt}, ${input.isDemo ?? false},
         ${input.now}, ${input.now})
      RETURNING id`;
    if (!row) throw new Error("createRequest returned no row");
    return { ok: true as const, id: row.id };
  });
}

/**
 * Edit own request. Locked fields (when live offers exist) keep their stored values even if the form
 * sent something else; expiry is never changed by an edit.
 */
export async function updateRequest(
  sql: Sql,
  input: { requestId: string; userId: string; data: RequestInput; now: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "not_editable" | "category_invalid" }> {
  return sql.begin(async (tx) => {
    const [cur] = await tx<
      { status: RequestStatus; expires_at: Date; title: string; category_id: string; quantity: number; unit: string; offers: number }[]
    >`
      SELECT r.status, r.expires_at, r.title, r.category_id, r.quantity, r.unit,
        (SELECT COUNT(*)::int FROM seller_offers o
          WHERE o.request_id = r.id AND (o.status = 'selected' OR (o.status = 'submitted' AND o.expires_at > ${input.now}))) AS offers
      FROM buyer_requests r
      WHERE r.id = ${input.requestId} AND r.buyer_user_id = ${input.userId}
      FOR UPDATE OF r`;
    if (!cur) return { ok: false as const, code: "not_found" as const };

    const policy = requestEditPolicy({ status: cur.status, expiresAt: cur.expires_at, activeOfferCount: cur.offers }, input.now);
    if (!policy.editable) return { ok: false as const, code: "not_editable" as const };
    const locked = (field: LockableField) => policy.locked.includes(field);
    const d = input.data;

    let categoryId = cur.category_id;
    let categoryName: string;
    if (locked("categorySlug")) {
      const [c] = await tx<{ name_fa: string }[]>`SELECT name_fa FROM categories WHERE id = ${cur.category_id}`;
      categoryName = c?.name_fa ?? "";
    } else {
      const [c] = await tx<{ id: string; name_fa: string }[]>`
        SELECT id, name_fa FROM categories WHERE slug = ${d.categorySlug} AND is_active = true`;
      if (!c) return { ok: false as const, code: "category_invalid" as const };
      categoryId = c.id;
      categoryName = c.name_fa;
    }

    const title = locked("title") ? cur.title : d.title;
    const quantity = locked("quantity") ? cur.quantity : d.quantity;
    const unit = locked("unit") ? cur.unit : d.unit;

    await tx`
      UPDATE buyer_requests SET
        title = ${title}, category_id = ${categoryId}, quantity = ${quantity}, unit = ${unit},
        brand = ${d.brand}, model = ${d.model}, reference_url = ${d.referenceUrl},
        description = ${d.description}, notes = ${d.notes}, flexible_quantity = ${d.flexibleQuantity},
        target_unit_price_toman = ${d.targetUnitPriceToman}, max_unit_price_toman = ${d.maxUnitPriceToman},
        price_negotiable = ${d.priceNegotiable}, delivery_city = ${d.deliveryCity}, delivery_method = ${d.deliveryMethod},
        needed_within_days = ${d.neededWithinDays}, urgency = ${d.urgency},
        search_text = ${buildSearchText([title, d.brand, d.model, categoryName])},
        updated_at = ${input.now}
      WHERE id = ${input.requestId}`;
    return { ok: true as const };
  });
}

export async function cancelRequest(
  sql: Sql,
  input: { requestId: string; userId: string; now: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "not_cancellable" }> {
  return sql.begin(async (tx) => {
    const [cur] = await tx<{ status: RequestStatus; selected_offer_id: string | null }[]>`
      SELECT status, selected_offer_id FROM buyer_requests
      WHERE id = ${input.requestId} AND buyer_user_id = ${input.userId}
      FOR UPDATE`;
    if (!cur) return { ok: false as const, code: "not_found" as const };
    if (!canCancelRequest(cur.status)) return { ok: false as const, code: "not_cancellable" as const };

    // Request first (clears the selected-offer link), then the offer goes back to "submitted".
    await tx`
      UPDATE buyer_requests
      SET status = 'cancelled', selected_offer_id = NULL, closed_at = ${input.now}, updated_at = ${input.now}
      WHERE id = ${input.requestId}`;
    if (cur.selected_offer_id) {
      await tx`UPDATE seller_offers SET status = 'submitted', updated_at = ${input.now} WHERE id = ${cur.selected_offer_id}`;
    }
    return { ok: true as const };
  });
}

/** Persist expiry of open requests whose deadline passed (daily job). Idempotent. */
export async function expireRequests(sql: Sql, now: Date): Promise<string[]> {
  const rows = await sql<{ id: string }[]>`
    UPDATE buyer_requests SET status = 'expired', closed_at = ${now}, updated_at = ${now}
    WHERE status = 'open' AND expires_at <= ${now}
    RETURNING id`;
  return rows.map((r) => r.id);
}

// ------------------------------------------------------------------ seller commands

export type SubmitOfferResult =
  | { ok: true; offerId: string; version: number; created: boolean }
  | { ok: false; code: "request_not_open" | "own_request" | "offer_locked" };

/**
 * Create, edit or re-submit the seller's single offer on a request. Locks the request row so it
 * cannot race a selection. An offer that is selected/rejected/accepted can no longer be changed.
 */
export async function submitOffer(
  sql: Sql,
  input: { requestId: string; sellerProfileId: string; sellerUserId: string; data: OfferInput; now: Date },
): Promise<SubmitOfferResult> {
  return sql.begin(async (tx) => {
    const [req] = await tx<{ status: RequestStatus; expires_at: Date; buyer_user_id: string }[]>`
      SELECT status, expires_at, buyer_user_id FROM buyer_requests WHERE id = ${input.requestId} FOR UPDATE`;
    if (!req || !isRequestOpen({ status: req.status, expiresAt: req.expires_at }, input.now)) {
      return { ok: false as const, code: "request_not_open" as const };
    }
    if (req.buyer_user_id === input.sellerUserId) return { ok: false as const, code: "own_request" as const };

    const d = input.data;
    const expiresAt = new Date(input.now.getTime() + d.validityDays * DAY);
    const rows = await tx<{ id: string; version: number; created: boolean }[]>`
      INSERT INTO seller_offers
        (request_id, seller_profile_id, min_quantity, available_quantity, shipping_fee_toman, delivery_days,
         warranty_months, terms, status, version, expires_at, created_at, updated_at)
      VALUES
        (${input.requestId}, ${input.sellerProfileId}, ${d.minQuantity}, ${d.availableQuantity}, ${d.shippingFeeToman},
         ${d.deliveryDays}, ${d.warrantyMonths}, ${d.terms}, 'submitted', 1, ${expiresAt}, ${input.now}, ${input.now})
      ON CONFLICT (request_id, seller_profile_id) DO UPDATE SET
        min_quantity = EXCLUDED.min_quantity, available_quantity = EXCLUDED.available_quantity,
        shipping_fee_toman = EXCLUDED.shipping_fee_toman, delivery_days = EXCLUDED.delivery_days,
        warranty_months = EXCLUDED.warranty_months, terms = EXCLUDED.terms, status = 'submitted',
        withdrawn_at = NULL, version = seller_offers.version + 1, expires_at = EXCLUDED.expires_at,
        updated_at = EXCLUDED.updated_at
        WHERE seller_offers.status IN ('submitted', 'withdrawn')
      RETURNING id, version, (xmax = 0) AS created`;
    const row = rows[0];
    if (!row) return { ok: false as const, code: "offer_locked" as const };

    await tx`DELETE FROM offer_price_tiers WHERE offer_id = ${row.id}`;
    for (const tier of d.tiers) {
      await tx`
        INSERT INTO offer_price_tiers (offer_id, min_quantity, unit_price_toman)
        VALUES (${row.id}, ${tier.minQuantity}, ${tier.unitPriceToman})`;
    }
    return { ok: true as const, offerId: row.id, version: row.version, created: row.created };
  });
}

/** Withdraw the seller's own offer. Not possible once it is selected. */
export async function withdrawOffer(
  sql: Sql,
  input: { requestId: string; sellerProfileId: string; now: Date },
): Promise<boolean> {
  const rows = await sql`
    UPDATE seller_offers
    SET status = 'withdrawn', withdrawn_at = ${input.now}, version = version + 1, updated_at = ${input.now}
    WHERE request_id = ${input.requestId} AND seller_profile_id = ${input.sellerProfileId} AND status = 'submitted'
    RETURNING id`;
  return rows.length > 0;
}

// ------------------------------------------------------------------ selection (owner)

export type SelectResult = { ok: true } | { ok: false; code: SelectRefusal | "not_found" };

/**
 * Select an offer. Everything is re-checked under a row lock with the CURRENT data: request open,
 * offer still submitted and unexpired, the version the buyer saw, and that the offer can serve the
 * current demand (creator + supporters).
 */
export async function selectOffer(
  sql: Sql,
  input: { requestId: string; offerId: string; ownerUserId: string; seenVersion: number; now: Date },
): Promise<SelectResult> {
  return sql.begin(async (tx) => {
    const [req] = await tx<{ status: RequestStatus; expires_at: Date; quantity: number; supporters: number }[]>`
      SELECT r.status, r.expires_at, r.quantity,
        COALESCE((SELECT SUM(s.quantity) FROM request_supporters s WHERE s.request_id = r.id AND s.status = 'active'), 0)::int AS supporters
      FROM buyer_requests r
      WHERE r.id = ${input.requestId} AND r.buyer_user_id = ${input.ownerUserId}
      FOR UPDATE OF r`;
    if (!req) return { ok: false as const, code: "not_found" as const };

    const [offer] = await tx<
      {
        status: "submitted" | "selected" | "withdrawn" | "rejected" | "accepted";
        expires_at: Date;
        version: number;
        min_quantity: number;
        available_quantity: number;
        shipping_fee_toman: number;
      }[]
    >`
      SELECT status, expires_at, version, min_quantity, available_quantity, shipping_fee_toman
      FROM seller_offers WHERE id = ${input.offerId} AND request_id = ${input.requestId}
      FOR UPDATE`;
    if (!offer) return { ok: false as const, code: "not_found" as const };

    const tiers = await tx<{ min_quantity: number; unit_price_toman: number }[]>`
      SELECT min_quantity, unit_price_toman FROM offer_price_tiers WHERE offer_id = ${input.offerId} ORDER BY min_quantity`;

    const demand = demandQuantity(req.quantity, [req.supporters]);
    const evaluation = evaluateOffer(
      {
        tiers: tiers.map((t) => ({ minQuantity: t.min_quantity, unitPriceToman: t.unit_price_toman })),
        minQuantity: offer.min_quantity,
        availableQuantity: offer.available_quantity,
        shippingFeeToman: offer.shipping_fee_toman,
      },
      demand,
    );

    const check = checkSelectOffer({
      viewer: { kind: "owner" },
      requestIsOpen: isRequestOpen({ status: req.status, expiresAt: req.expires_at }, input.now),
      offer: { status: offer.status, expiresAt: offer.expires_at, version: offer.version },
      seenVersion: input.seenVersion,
      evaluation,
      now: input.now,
    });
    if (!check.ok) return { ok: false as const, code: check.code };

    await tx`UPDATE seller_offers SET status = 'selected', updated_at = ${input.now} WHERE id = ${input.offerId}`;
    await tx`
      UPDATE buyer_requests
      SET status = 'offer_selected', selected_offer_id = ${input.offerId}, updated_at = ${input.now}
      WHERE id = ${input.requestId}`;
    return { ok: true as const };
  });
}

/** Go back from "offer selected" to "open" (before any order exists). */
export async function unselectOffer(
  sql: Sql,
  input: { requestId: string; ownerUserId: string; now: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "not_selected" }> {
  return sql.begin(async (tx) => {
    const [cur] = await tx<{ status: RequestStatus; selected_offer_id: string | null }[]>`
      SELECT status, selected_offer_id FROM buyer_requests
      WHERE id = ${input.requestId} AND buyer_user_id = ${input.ownerUserId}
      FOR UPDATE`;
    if (!cur) return { ok: false as const, code: "not_found" as const };
    if (cur.status !== "offer_selected" || !cur.selected_offer_id) return { ok: false as const, code: "not_selected" as const };

    await tx`
      UPDATE buyer_requests SET status = 'open', selected_offer_id = NULL, updated_at = ${input.now}
      WHERE id = ${input.requestId}`;
    await tx`UPDATE seller_offers SET status = 'submitted', updated_at = ${input.now} WHERE id = ${cur.selected_offer_id}`;
    return { ok: true as const };
  });
}

// ------------------------------------------------------------------ supporters (aggregated demand)

/** Add or update the user's non-binding demand. The open/not-owner checks are part of the statement. */
export async function upsertSupport(
  sql: Sql,
  input: { requestId: string; userId: string; quantity: number; now: Date },
): Promise<boolean> {
  const rows = await sql`
    INSERT INTO request_supporters (request_id, user_id, quantity, status, created_at, updated_at)
    SELECT r.id, ${input.userId}, ${input.quantity}, 'active', ${input.now}, ${input.now}
    FROM buyer_requests r
    WHERE r.id = ${input.requestId} AND r.status = 'open' AND r.expires_at > ${input.now} AND r.buyer_user_id <> ${input.userId}
    ON CONFLICT (request_id, user_id) DO UPDATE
      SET quantity = EXCLUDED.quantity, status = 'active', updated_at = EXCLUDED.updated_at
    RETURNING id`;
  return rows.length > 0;
}

export async function withdrawSupport(sql: Sql, input: { requestId: string; userId: string; now: Date }): Promise<boolean> {
  const rows = await sql`
    UPDATE request_supporters SET status = 'withdrawn', updated_at = ${input.now}
    WHERE request_id = ${input.requestId} AND user_id = ${input.userId} AND status = 'active'
    RETURNING id`;
  return rows.length > 0;
}
