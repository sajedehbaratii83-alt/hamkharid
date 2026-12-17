import { z } from "zod";
import { requestDisplayStatus, type DeliveryMethod, type OfferStatus, type RequestStatus, type Unit, type Urgency } from "../domain/request";
import type { MyRequestRow, OfferView, RequestDetail, RequestSummary } from "./types";

const tiersSchema = z.array(z.object({ minQuantity: z.number().int(), unitPriceToman: z.number().int() })).min(1);

export interface RequestRow {
  id: string;
  title: string;
  category_name: string;
  category_slug: string;
  brand: string | null;
  quantity: number;
  unit: Unit;
  target_unit_price_toman: number | null;
  max_unit_price_toman: number | null;
  delivery_city: string;
  needed_within_days: number;
  urgency: Urgency;
  status: RequestStatus;
  expires_at: Date;
  created_at: Date;
  supporter_qty: number;
  supporter_count: number;
  active_offer_count: number;
  my_offer_status: OfferStatus | null;
  is_demo: boolean;
}

export interface RequestDetailRow extends RequestRow {
  model: string | null;
  reference_url: string | null;
  description: string;
  notes: string;
  flexible_quantity: boolean;
  price_negotiable: boolean;
  delivery_method: DeliveryMethod;
  buyer_user_id: string;
  selected_offer_id: string | null;
  closed_at: Date | null;
}

export function mapRequestRow(row: RequestRow, now: Date): RequestSummary {
  return {
    id: row.id,
    title: row.title,
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    brand: row.brand,
    quantity: row.quantity,
    unit: row.unit,
    targetUnitPriceToman: row.target_unit_price_toman,
    maxUnitPriceToman: row.max_unit_price_toman,
    deliveryCity: row.delivery_city,
    neededWithinDays: row.needed_within_days,
    urgency: row.urgency,
    status: row.status,
    displayStatus: requestDisplayStatus(
      { status: row.status, expiresAt: row.expires_at, activeOfferCount: row.active_offer_count },
      now,
    ),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    demandQuantity: row.quantity + row.supporter_qty,
    buyerCount: 1 + row.supporter_count,
    activeOfferCount: row.active_offer_count,
    myOfferStatus: row.my_offer_status,
    isDemo: row.is_demo,
  };
}

export function mapRequestDetailRow(row: RequestDetailRow, now: Date): RequestDetail {
  return {
    ...mapRequestRow(row, now),
    model: row.model,
    referenceUrl: row.reference_url,
    description: row.description,
    notes: row.notes,
    flexibleQuantity: row.flexible_quantity,
    priceNegotiable: row.price_negotiable,
    deliveryMethod: row.delivery_method,
    buyerUserId: row.buyer_user_id,
    selectedOfferId: row.selected_offer_id,
    closedAt: row.closed_at,
  };
}

export interface OfferRow {
  id: string;
  request_id: string;
  seller_profile_id: string;
  seller_name: string;
  seller_slug: string;
  seller_city: string | null;
  seller_since: Date;
  min_quantity: number;
  available_quantity: number;
  tiers: unknown;
  shipping_fee_toman: number;
  delivery_days: number;
  warranty_months: number | null;
  terms: string;
  status: OfferStatus;
  version: number;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
  is_selected: boolean;
}

export function mapOfferRow(row: OfferRow): OfferView {
  // Corrupt tier data must fail loudly: a wrong price is worse than an error page.
  const tiers = tiersSchema.parse(row.tiers);
  return {
    id: row.id,
    requestId: row.request_id,
    sellerProfileId: row.seller_profile_id,
    sellerName: row.seller_name,
    sellerSlug: row.seller_slug,
    sellerCity: row.seller_city,
    sellerSince: row.seller_since,
    minQuantity: row.min_quantity,
    availableQuantity: row.available_quantity,
    tiers,
    shippingFeeToman: row.shipping_fee_toman,
    deliveryDays: row.delivery_days,
    warrantyMonths: row.warranty_months,
    terms: row.terms,
    status: row.status,
    version: row.version,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isSelected: row.is_selected,
  };
}

export interface MyRequestDbRow {
  id: string;
  title: string;
  status: RequestStatus;
  quantity: number;
  unit: Unit;
  expires_at: Date;
  created_at: Date;
  active_offer_count: number;
  supporter_qty: number;
}

export function mapMyRequestRow(row: MyRequestDbRow, now: Date): MyRequestRow {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    displayStatus: requestDisplayStatus(
      { status: row.status, expiresAt: row.expires_at, activeOfferCount: row.active_offer_count },
      now,
    ),
    quantity: row.quantity,
    unit: row.unit,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    activeOfferCount: row.active_offer_count,
    demandQuantity: row.quantity + row.supporter_qty,
  };
}
