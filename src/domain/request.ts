/**
 * Buyer request (RFQ) and seller offer rules. Pure functions: no database, no clock
 * (callers pass `now`), so every rule is unit-tested.
 *
 * Important principles
 *  - A request or an offer is NOT an order and NOT a payment.
 *  - Offers are confidential: only the request owner and the offering seller can see them.
 *  - Selecting an offer records which VERSION the buyer saw (no bait-and-switch).
 */
import { currentTier, type PriceTier } from "./group-buy";

// ---------------------------------------------------------------- constants (product defaults)

export const UNITS = ["piece", "pack", "pair", "set", "kg", "liter", "meter"] as const;
export type Unit = (typeof UNITS)[number];

export const DELIVERY_METHODS = ["shipping", "pickup", "any"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export const URGENCY_LEVELS = ["normal", "urgent"] as const;
export type Urgency = (typeof URGENCY_LEVELS)[number];

/** How long a request stays visible. Assumption (see docs/OPEN_QUESTIONS.md). */
export const REQUEST_EXPIRY_DAYS = [7, 14, 30] as const;
export const DEFAULT_REQUEST_EXPIRY_DAYS = 14;

export const NEEDED_WITHIN_DAYS = [3, 7, 10, 14, 30] as const;

/** How long an offer stays valid (days from submission). */
export const OFFER_VALIDITY_DAYS = [1, 3, 5, 7, 14] as const;
export const DEFAULT_OFFER_VALIDITY_DAYS = 3;

/** Abuse limits. */
export const MAX_OPEN_REQUESTS_PER_USER = 20;
export const MAX_OFFER_TIERS = 6;

// ---------------------------------------------------------------- request status

export const REQUEST_STATUSES = [
  "open",
  "offer_selected",
  "converted_to_order",
  "expired",
  "cancelled",
  "removed",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export type RequestDisplayStatus =
  | "waiting_offers"
  | "receiving_offers"
  | "offer_selected"
  | "converted_to_order"
  | "expired"
  | "cancelled"
  | "removed";

/** Status users should SEE. Expiry is derived from time, so it is correct even before the daily job runs. */
export function requestDisplayStatus(
  input: { status: RequestStatus; expiresAt: Date; activeOfferCount: number },
  now: Date,
): RequestDisplayStatus {
  const { status } = input;
  if (status !== "open") return status;
  if (now.getTime() >= input.expiresAt.getTime()) return "expired";
  return input.activeOfferCount > 0 ? "receiving_offers" : "waiting_offers";
}

/** Open for new offers and new supporters. */
export function isRequestOpen(input: { status: RequestStatus; expiresAt: Date }, now: Date): boolean {
  return input.status === "open" && now.getTime() < input.expiresAt.getTime();
}

/** Status to persist when the deadline passed (daily job). Idempotent. */
export function statusAfterExpiry(input: { status: RequestStatus; expiresAt: Date }, now: Date): RequestStatus | null {
  return input.status === "open" && now.getTime() >= input.expiresAt.getTime() ? "expired" : null;
}

export const LOCKABLE_FIELDS = ["title", "categorySlug", "quantity", "unit"] as const;
export type LockableField = (typeof LOCKABLE_FIELDS)[number];

/**
 * Editing rules for the owner. Only open (not expired) requests are editable. Once at least one
 * live offer exists, the core requirements are locked so offers cannot be invalidated silently.
 */
export function requestEditPolicy(
  input: { status: RequestStatus; expiresAt: Date; activeOfferCount: number },
  now: Date,
): { editable: boolean; locked: readonly LockableField[] } {
  if (!isRequestOpen(input, now)) return { editable: false, locked: LOCKABLE_FIELDS };
  return { editable: true, locked: input.activeOfferCount > 0 ? LOCKABLE_FIELDS : [] };
}

/** The owner can cancel while it is open or an offer is selected (before an order exists). */
export function canCancelRequest(status: RequestStatus): boolean {
  return status === "open" || status === "offer_selected";
}

// ---------------------------------------------------------------- viewer permissions

export type Viewer =
  | { kind: "guest" }
  | { kind: "owner" }
  | { kind: "seller"; verified: boolean }
  | { kind: "user" };

/** Offers are confidential: owner sees all, a seller sees only their own, everyone else sees none. */
export function canSeeAllOffers(viewer: Viewer): boolean {
  return viewer.kind === "owner";
}

export type OfferRefusal =
  | "not_a_seller"
  | "seller_not_verified"
  | "own_request"
  | "request_closed"
  | "offer_locked";

/** May this viewer submit a (new) offer on a request? */
export function canSubmitOffer(input: {
  viewer: Viewer;
  isRequestOpen: boolean;
}): { ok: true } | { ok: false; code: OfferRefusal } {
  const { viewer } = input;
  if (viewer.kind === "owner") return { ok: false, code: "own_request" };
  if (viewer.kind !== "seller") return { ok: false, code: "not_a_seller" };
  if (!viewer.verified) return { ok: false, code: "seller_not_verified" };
  if (!input.isRequestOpen) return { ok: false, code: "request_closed" };
  return { ok: true };
}

// ---------------------------------------------------------------- offers

export type OfferStatus = "submitted" | "selected" | "withdrawn" | "rejected" | "accepted";

export type OfferDisplayStatus = "active" | "selected" | "accepted" | "withdrawn" | "rejected" | "expired" | "closed";

/**
 * Status shown for an offer. "closed" = the request is no longer accepting offers (expired,
 * cancelled, removed, or another offer was selected) while this one was still just submitted.
 */
export function offerDisplayStatus(
  input: { status: OfferStatus; expiresAt: Date; isSelectedOffer: boolean },
  requestStatus: RequestStatus,
  now: Date,
): OfferDisplayStatus {
  if (input.status === "withdrawn") return "withdrawn";
  if (input.status === "rejected") return "rejected";
  if (input.status === "accepted") return "accepted";
  if (input.status === "selected" && input.isSelectedOffer) return "selected";
  if (now.getTime() >= input.expiresAt.getTime()) return "expired";
  if (requestStatus !== "open") return "closed";
  return "active";
}

/** Sellers can edit or withdraw only while the offer is plainly active (not selected, not closed). */
export function canModifyOffer(
  input: { status: OfferStatus; expiresAt: Date },
  requestStatus: RequestStatus,
  now: Date,
): boolean {
  return (
    input.status === "submitted" &&
    requestStatus === "open" &&
    now.getTime() < input.expiresAt.getTime()
  );
}

export interface OfferTerms {
  tiers: readonly PriceTier[];
  minQuantity: number;
  availableQuantity: number;
  shippingFeeToman: number;
}

export type OfferIssue = "below_min" | "above_available";

export interface OfferEvaluation {
  eligible: boolean;
  issues: OfferIssue[];
  /** Quantity the numbers below are computed for (demand clamped into the seller's range). */
  quantityUsed: number;
  unitPriceToman: number;
  subtotalToman: number;
  shippingFeeToman: number;
  totalToman: number;
}

/**
 * How an offer looks for a given total DEMAND (creator + supporters). Price comes from the tier that
 * applies to the quantity. If demand is outside the seller's range, the offer is not eligible and the
 * numbers are shown for the closest quantity the seller can serve.
 */
export function evaluateOffer(offer: OfferTerms, demandQuantity: number): OfferEvaluation {
  if (!Number.isSafeInteger(demandQuantity) || demandQuantity < 1) {
    throw new RangeError("demandQuantity must be a positive integer");
  }
  const issues: OfferIssue[] = [];
  if (demandQuantity < offer.minQuantity) issues.push("below_min");
  if (demandQuantity > offer.availableQuantity) issues.push("above_available");

  const quantityUsed = Math.min(Math.max(demandQuantity, offer.minQuantity), offer.availableQuantity);
  const unitPriceToman = currentTier(offer.tiers, quantityUsed).unitPriceToman;
  const subtotalToman = unitPriceToman * quantityUsed;
  const totalToman = subtotalToman + offer.shippingFeeToman;
  if (!Number.isSafeInteger(totalToman)) throw new RangeError("total is too large");

  return {
    eligible: issues.length === 0,
    issues,
    quantityUsed,
    unitPriceToman,
    subtotalToman,
    shippingFeeToman: offer.shippingFeeToman,
    totalToman,
  };
}

export type SelectRefusal =
  | "request_not_open"
  | "offer_not_active"
  | "offer_changed"
  | "offer_not_eligible"
  | "not_owner";

/** Can the owner select this offer right now? `seenVersion` is the version shown to the buyer. */
export function checkSelectOffer(input: {
  viewer: Viewer;
  requestIsOpen: boolean;
  offer: { status: OfferStatus; expiresAt: Date; version: number };
  seenVersion: number;
  evaluation: Pick<OfferEvaluation, "eligible">;
  now: Date;
}): { ok: true } | { ok: false; code: SelectRefusal } {
  if (input.viewer.kind !== "owner") return { ok: false, code: "not_owner" };
  if (!input.requestIsOpen) return { ok: false, code: "request_not_open" };
  if (input.offer.status !== "submitted" || input.now.getTime() >= input.offer.expiresAt.getTime()) {
    return { ok: false, code: "offer_not_active" };
  }
  if (input.offer.version !== input.seenVersion) return { ok: false, code: "offer_changed" };
  if (!input.evaluation.eligible) return { ok: false, code: "offer_not_eligible" };
  return { ok: true };
}

// ---------------------------------------------------------------- supporters (aggregated demand)

/** Creator quantity + active supporters. */
export function demandQuantity(creatorQuantity: number, supporterQuantities: readonly number[]): number {
  return supporterQuantities.reduce((sum, q) => sum + q, creatorQuantity);
}

export type SupportRefusal = "own_request" | "request_closed" | "quantity_out_of_range";

export function checkSupport(input: {
  isOwner: boolean;
  isRequestOpen: boolean;
  quantity: number;
}): { ok: true } | { ok: false; code: SupportRefusal } {
  if (input.isOwner) return { ok: false, code: "own_request" };
  if (!input.isRequestOpen) return { ok: false, code: "request_closed" };
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > 10_000) {
    return { ok: false, code: "quantity_out_of_range" };
  }
  return { ok: true };
}

/** Sorting helpers for the buyer's offer list. */
export type OfferSort = "price_asc" | "total_asc" | "delivery_asc";

export function sortOffers<T extends { evaluation: OfferEvaluation; deliveryDays: number }>(
  offers: readonly T[],
  sort: OfferSort,
): T[] {
  const key = (o: T) =>
    sort === "price_asc" ? o.evaluation.unitPriceToman : sort === "total_asc" ? o.evaluation.totalToman : o.deliveryDays;
  // Eligible offers first, then by the chosen key; stable for ties.
  return [...offers]
    .map((offer, index) => ({ offer, index }))
    .sort((a, b) => {
      if (a.offer.evaluation.eligible !== b.offer.evaluation.eligible) return a.offer.evaluation.eligible ? -1 : 1;
      return key(a.offer) - key(b.offer) || a.index - b.index;
    })
    .map((x) => x.offer);
}
