import "server-only";
import type { Sql } from "@/db/client";
import { checkCancelListing, type CancelListingRefusal } from "@/domain/moderation";
import { MAX_ACTIVE_LISTINGS_PER_SELLER, listingWindow, type ListingInput } from "@/domain/listing";
import type { SellerRegistrationInput } from "@/domain/seller-onboarding";
import { applyReview, canSubmitVerification, reviewNeedsReason, reviewNotificationKind, type ReviewAction, type SellerStatus } from "@/domain/seller-review";
import { buildSearchText } from "@/marketplace/params";
import { insertNotification } from "@/notifications/queries";

export interface SellerOverview {
  id: string;
  storeName: string;
  slug: string;
  city: string | null;
  status: SellerStatus;
  latestNote: string | null;
  latestVerificationStatus: "pending" | "approved" | "rejected" | null;
  submittedAt: Date | null;
}

export async function getSellerOverview(sql: Sql, userId: string): Promise<SellerOverview | null> {
  const [r] = await sql<
    {
      id: string; store_name: string; slug: string; city: string | null; verification_status: SellerStatus;
      v_status: "pending" | "approved" | "rejected" | null; v_notes: string | null; v_submitted: Date | null;
    }[]
  >`
    SELECT sp.id, sp.store_name, sp.slug, sp.city, sp.verification_status,
           v.status AS v_status, v.notes AS v_notes, v.submitted_at AS v_submitted
    FROM seller_profiles sp
    LEFT JOIN LATERAL (
      SELECT status, notes, submitted_at FROM seller_verifications
      WHERE seller_profile_id = sp.id ORDER BY submitted_at DESC LIMIT 1
    ) v ON true
    WHERE sp.user_id = ${userId}`;
  return r
    ? {
        id: r.id, storeName: r.store_name, slug: r.slug, city: r.city, status: r.verification_status,
        latestNote: r.v_notes, latestVerificationStatus: r.v_status, submittedAt: r.v_submitted,
      }
    : null;
}

export type RegisterSellerResult =
  | { ok: true; sellerProfileId: string }
  | { ok: false; code: "not_allowed" | "pending_already" };

/**
 * Create the seller profile + a pending verification, or let a rejected/unverified seller re-submit with
 * corrected data. The user row is locked so two parallel submissions cannot create two pending requests.
 */
export async function registerSeller(
  sql: Sql,
  input: { userId: string; data: SellerRegistrationInput; slug: string; now: Date },
): Promise<RegisterSellerResult> {
  return sql.begin(async (tx) => {
    await tx`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`;
    const d = input.data;
    const [existing] = await tx<{ id: string; verification_status: SellerStatus }[]>`
      SELECT id, verification_status FROM seller_profiles WHERE user_id = ${input.userId} FOR UPDATE`;

    let profileId: string;
    if (!existing) {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO seller_profiles (user_id, store_name, slug, description, city, service_regions, verification_status, created_at, updated_at)
        VALUES (${input.userId}, ${d.storeName}, ${input.slug}, ${d.description}, ${d.city}, ${d.serviceRegions}, 'pending', ${input.now}, ${input.now})
        RETURNING id`;
      if (!row) throw new Error("registerSeller: no row");
      profileId = row.id;
    } else {
      if (existing.verification_status === "pending") return { ok: false as const, code: "pending_already" as const };
      if (!canSubmitVerification(existing.verification_status)) return { ok: false as const, code: "not_allowed" as const };
      await tx`
        UPDATE seller_profiles
        SET store_name = ${d.storeName}, description = ${d.description}, city = ${d.city}, service_regions = ${d.serviceRegions},
            verification_status = 'pending', updated_at = ${input.now}
        WHERE id = ${existing.id}`;
      profileId = existing.id;
    }

    await tx`
      INSERT INTO seller_verifications (seller_profile_id, status, submitted_at, legal_name, business_type, license_number)
      VALUES (${profileId}, 'pending', ${input.now}, ${d.legalName}, ${d.businessType}, ${d.licenseNumber})`;
    // The role alone gives no power: every seller action also checks verification_status = 'verified'.
    await tx`INSERT INTO user_roles (user_id, role) VALUES (${input.userId}, 'seller') ON CONFLICT DO NOTHING`;
    await tx`
      INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id)
      VALUES (${input.userId}, 'seller.submitted', 'seller_profile', ${profileId})`;
    await insertNotification(tx, { userId: input.userId, kind: "seller_submitted", params: { store: d.storeName }, link: "/sellers/register" });
    return { ok: true as const, sellerProfileId: profileId };
  });
}

// ---------------------------------------------------------------- admin review

export interface SellerReviewRow {
  id: string;
  userId: string;
  storeName: string;
  city: string | null;
  status: SellerStatus;
  phone: string;
  description: string | null;
  serviceRegions: string | null;
  legalName: string | null;
  businessType: string | null;
  licenseNumber: string | null;
  submittedAt: Date | null;
  note: string | null;
}

async function listSellers(sql: Sql, statuses: readonly SellerStatus[], limit: number): Promise<SellerReviewRow[]> {
  const rows = await sql<
    {
      id: string; user_id: string; store_name: string; city: string | null; verification_status: SellerStatus; phone_e164: string;
      description: string | null; service_regions: string | null; legal_name: string | null; business_type: string | null;
      license_number: string | null; submitted_at: Date | null; notes: string | null;
    }[]
  >`
    SELECT sp.id, sp.user_id, sp.store_name, sp.city, sp.verification_status, u.phone_e164,
           sp.description, sp.service_regions,
           v.legal_name, v.business_type, v.license_number, v.submitted_at, v.notes
    FROM seller_profiles sp
    JOIN users u ON u.id = sp.user_id
    LEFT JOIN LATERAL (
      SELECT legal_name, business_type, license_number, submitted_at, notes FROM seller_verifications
      WHERE seller_profile_id = sp.id ORDER BY submitted_at DESC LIMIT 1
    ) v ON true
    WHERE sp.verification_status IN ${sql(statuses as SellerStatus[])}
    ORDER BY v.submitted_at ASC NULLS LAST, sp.created_at ASC
    LIMIT ${limit}`;
  return rows.map((r) => ({
    id: r.id, userId: r.user_id, storeName: r.store_name, city: r.city, status: r.verification_status, phone: r.phone_e164,
    description: r.description, serviceRegions: r.service_regions, legalName: r.legal_name, businessType: r.business_type,
    licenseNumber: r.license_number, submittedAt: r.submitted_at, note: r.notes,
  }));
}

export const listPendingSellers = (sql: Sql) => listSellers(sql, ["pending"], 50);
export const listOtherSellers = (sql: Sql) => listSellers(sql, ["verified", "suspended", "rejected"], 50);

export type ReviewSellerResult =
  | { ok: true; newStatus: SellerStatus }
  | { ok: false; code: "not_found" | "invalid_transition" | "reason_required" };

/**
 * One transaction: lock the seller, check the state machine, update the status and the verification record,
 * write the audit row and notify the seller. If anything fails nothing is changed.
 */
export async function reviewSeller(
  sql: Sql,
  input: { sellerProfileId: string; reviewerUserId: string; action: ReviewAction; note: string | null; now: Date },
): Promise<ReviewSellerResult> {
  if (reviewNeedsReason(input.action) && !input.note) return { ok: false, code: "reason_required" };
  return sql.begin(async (tx) => {
    const [sp] = await tx<{ id: string; user_id: string; store_name: string; verification_status: SellerStatus }[]>`
      SELECT id, user_id, store_name, verification_status FROM seller_profiles WHERE id = ${input.sellerProfileId} FOR UPDATE`;
    if (!sp) return { ok: false as const, code: "not_found" as const };
    const next = applyReview(sp.verification_status, input.action);
    if (!next) return { ok: false as const, code: "invalid_transition" as const };

    await tx`UPDATE seller_profiles SET verification_status = ${next}, updated_at = ${input.now} WHERE id = ${sp.id}`;
    if (input.action === "approve" || input.action === "reject") {
      await tx`
        UPDATE seller_verifications
        SET status = ${input.action === "approve" ? "approved" : "rejected"}, reviewed_by = ${input.reviewerUserId},
            reviewed_at = ${input.now}, notes = ${input.note}
        WHERE seller_profile_id = ${sp.id} AND status = 'pending'`;
    }
    await tx`
      INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
      VALUES (${input.reviewerUserId}, ${`seller.${input.action}`}, 'seller_profile', ${sp.id},
              ${tx.json({ from: sp.verification_status, to: next, hasNote: input.note !== null })})`;
    await insertNotification(tx, {
      userId: sp.user_id,
      kind: reviewNotificationKind(input.action),
      params: { store: sp.store_name, reason: input.note ?? "" },
      link: input.action === "approve" || input.action === "reinstate" ? "/account/seller" : "/sellers/register",
    });
    return { ok: true as const, newStatus: next };
  });
}

// ---------------------------------------------------------------- seller dashboard

export interface SellerStats {
  activeListings: number;
  confirmedQuantity: number;
  openOffers: number;
  ordersToHandle: number;
  completedOrders: number;
  completedValueToman: number;
}

/** Real counts only. No estimates, no "conversion rate" without real impression data. */
export async function getSellerStats(sql: Sql, sellerProfileId: string): Promise<SellerStats> {
  const [r] = await sql<
    { active: number; confirmed: number; offers: number; handle: number; completed: number; value: string }[]
  >`
    SELECT
      (SELECT COUNT(*)::int FROM group_purchases gp JOIN products p ON p.id = gp.product_id
        WHERE p.seller_profile_id = ${sellerProfileId} AND p.status = 'active' AND gp.status IN ('active', 'threshold_reached')) AS active,
      (SELECT COALESCE(SUM(gpa.quantity), 0)::int FROM group_participants gpa
        JOIN group_purchases gp ON gp.id = gpa.group_purchase_id JOIN products p ON p.id = gp.product_id
        WHERE p.seller_profile_id = ${sellerProfileId} AND gpa.status = 'confirmed' AND gp.status IN ('active', 'threshold_reached')) AS confirmed,
      (SELECT COUNT(*)::int FROM seller_offers WHERE seller_profile_id = ${sellerProfileId} AND status IN ('submitted', 'selected')) AS offers,
      (SELECT COUNT(*)::int FROM orders WHERE seller_profile_id = ${sellerProfileId} AND status IN ('paid', 'processing')) AS handle,
      (SELECT COUNT(*)::int FROM orders WHERE seller_profile_id = ${sellerProfileId} AND status = 'completed') AS completed,
      (SELECT COALESCE(SUM(total_toman::bigint), 0)::text FROM orders WHERE seller_profile_id = ${sellerProfileId} AND status = 'completed') AS value`;
  return {
    activeListings: r?.active ?? 0,
    confirmedQuantity: r?.confirmed ?? 0,
    openOffers: r?.offers ?? 0,
    ordersToHandle: r?.handle ?? 0,
    completedOrders: r?.completed ?? 0,
    completedValueToman: Number(r?.value ?? 0),
  };
}

export interface ListingRow {
  groupBuyId: string;
  title: string;
  status: string;
  productStatus: string;
  minTotalQuantity: number;
  confirmedQuantity: number;
  startsAt: Date;
  endsAt: Date;
  isDemo: boolean;
}

export async function listSellerListings(sql: Sql, sellerProfileId: string): Promise<ListingRow[]> {
  const rows = await sql<
    { id: string; title: string; status: string; p_status: string; min_total_quantity: number; confirmed: number; starts_at: Date; ends_at: Date; is_demo: boolean }[]
  >`
    SELECT gp.id, p.title, gp.status, p.status AS p_status, gp.min_total_quantity,
           COALESCE((SELECT SUM(quantity) FROM group_participants x WHERE x.group_purchase_id = gp.id AND x.status = 'confirmed'), 0)::int AS confirmed,
           gp.starts_at, gp.ends_at, gp.is_demo
    FROM group_purchases gp JOIN products p ON p.id = gp.product_id
    WHERE p.seller_profile_id = ${sellerProfileId}
    ORDER BY gp.created_at DESC
    LIMIT 100`;
  return rows.map((r) => ({
    groupBuyId: r.id, title: r.title, status: r.status, productStatus: r.p_status, minTotalQuantity: r.min_total_quantity,
    confirmedQuantity: r.confirmed, startsAt: r.starts_at, endsAt: r.ends_at, isDemo: r.is_demo,
  }));
}

export async function listActiveCategories(sql: Sql): Promise<{ slug: string; name: string }[]> {
  const rows = await sql<{ slug: string; name_fa: string }[]>`SELECT slug, name_fa FROM categories WHERE is_active = true ORDER BY sort_order, name_fa`;
  return rows.map((r) => ({ slug: r.slug, name: r.name_fa }));
}

export type CreateListingResult =
  | { ok: true; groupBuyId: string; productId: string }
  | { ok: false; code: "not_verified" | "category_invalid" | "limit_reached" };

/**
 * Product + images + group purchase + price tiers in ONE transaction. The seller row is locked while
 * we check "still verified" and "under the active-listing limit", so a suspension cannot be raced.
 */
export async function createListing(
  sql: Sql,
  input: { sellerProfileId: string; data: ListingInput; imageUrls: string[]; now: Date },
): Promise<CreateListingResult> {
  return sql.begin(async (tx) => {
    const [seller] = await tx<{ verification_status: SellerStatus }[]>`
      SELECT verification_status FROM seller_profiles WHERE id = ${input.sellerProfileId} FOR SHARE`;
    if (!seller || seller.verification_status !== "verified") return { ok: false as const, code: "not_verified" as const };

    // Serialize this seller's creations so the limit check cannot be raced.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`create_listing:${input.sellerProfileId}`}))`;
    const [open] = await tx<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM group_purchases gp JOIN products p ON p.id = gp.product_id
      WHERE p.seller_profile_id = ${input.sellerProfileId} AND gp.status IN ('active', 'threshold_reached') AND gp.is_demo = false`;
    if ((open?.n ?? 0) >= MAX_ACTIVE_LISTINGS_PER_SELLER) return { ok: false as const, code: "limit_reached" as const };

    const p = input.data.product;
    const g = input.data.group;
    const [category] = await tx<{ id: string; name_fa: string }[]>`SELECT id, name_fa FROM categories WHERE slug = ${p.categorySlug} AND is_active = true`;
    if (!category) return { ok: false as const, code: "category_invalid" as const };

    const [product] = await tx<{ id: string }[]>`
      INSERT INTO products (seller_profile_id, category_id, title, brand, model, description, warranty_months, search_text, status, created_at, updated_at)
      VALUES (${input.sellerProfileId}, ${category.id}, ${p.title}, ${p.brand}, ${p.model}, ${p.description}, ${p.warrantyMonths},
              ${buildSearchText([p.title, p.brand, p.model, category.name_fa])}, 'active', ${input.now}, ${input.now})
      RETURNING id`;
    if (!product) throw new Error("createListing: no product");

    for (const [i, url] of input.imageUrls.entries()) {
      await tx`INSERT INTO product_media (product_id, url, alt_text, sort_order) VALUES (${product.id}, ${url}, ${p.title}, ${i})`;
    }

    const { startsAt, endsAt } = listingWindow(input.now, g.durationDays);
    const [gp] = await tx<{ id: string }[]>`
      INSERT INTO group_purchases
        (product_id, status, min_total_quantity, max_total_quantity, min_per_buyer, max_per_buyer, starts_at, ends_at,
         shipping_fee_toman, delivery_days_min, delivery_days_max, coverage, reference_price_toman, created_at, updated_at)
      VALUES
        (${product.id}, 'active', ${g.minTotalQuantity}, ${g.maxTotalQuantity}, ${g.minPerBuyer}, ${g.maxPerBuyer}, ${startsAt}, ${endsAt},
         ${g.shippingFeeToman}, ${g.deliveryDaysMin}, ${g.deliveryDaysMax}, ${g.coverage}, ${g.referencePriceToman}, ${input.now}, ${input.now})
      RETURNING id`;
    if (!gp) throw new Error("createListing: no group purchase");
    for (const tier of g.tiers) {
      await tx`INSERT INTO group_price_tiers (group_purchase_id, min_quantity, unit_price_toman) VALUES (${gp.id}, ${tier.minQuantity}, ${tier.unitPriceToman})`;
    }
    await tx`
      INSERT INTO audit_logs (action, entity_type, entity_id, metadata)
      VALUES ('listing.created', 'group_purchase', ${gp.id}, ${tx.json({ sellerProfileId: input.sellerProfileId, images: input.imageUrls.length })})`;
    return { ok: true as const, groupBuyId: gp.id, productId: product.id };
  });
}

export type CancelListingResult = { ok: true } | { ok: false; code: "not_found" | CancelListingRefusal };

/** Cancel an untouched listing. Refuses as soon as any order or paid participant exists (that needs the refund flow). */
export async function cancelListing(
  sql: Sql,
  input: { groupBuyId: string; sellerProfileId: string; now: Date },
): Promise<CancelListingResult> {
  return sql.begin(async (tx) => {
    const [gp] = await tx<{ id: string; status: string }[]>`
      SELECT gp.id, gp.status FROM group_purchases gp JOIN products p ON p.id = gp.product_id
      WHERE gp.id = ${input.groupBuyId} AND p.seller_profile_id = ${input.sellerProfileId}
      FOR UPDATE OF gp`;
    if (!gp) return { ok: false as const, code: "not_found" as const };
    const [c] = await tx<{ confirmed: number; live: number }[]>`
      SELECT
        (SELECT COALESCE(SUM(quantity), 0)::int FROM group_participants WHERE group_purchase_id = ${gp.id} AND status = 'confirmed') AS confirmed,
        (SELECT COUNT(*)::int FROM orders WHERE group_purchase_id = ${gp.id} AND status NOT IN ('cancelled', 'expired', 'refunded')) AS live`;
    const check = checkCancelListing({ status: gp.status, confirmedQuantity: c?.confirmed ?? 0, liveOrders: c?.live ?? 0 });
    if (!check.ok) return { ok: false as const, code: check.code };
    await tx`UPDATE group_purchases SET status = 'cancelled', closed_at = ${input.now}, updated_at = ${input.now} WHERE id = ${gp.id}`;
    await tx`
      INSERT INTO audit_logs (action, entity_type, entity_id, metadata)
      VALUES ('listing.cancelled', 'group_purchase', ${gp.id}, ${tx.json({ sellerProfileId: input.sellerProfileId })})`;
    return { ok: true as const };
  });
}
