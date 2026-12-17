/**
 * Group-buy domain rules. Pure functions only (no database, no clock): every
 * function receives what it needs, so behavior is easy to test.
 *
 * Vocabulary
 *  - confirmed quantity : units from participants whose order is confirmed. ONLY this counts.
 *  - interested         : non-binding interest (no payment). Never counts toward the threshold.
 *  - threshold          : min_total_quantity. The group succeeds when confirmed >= threshold.
 *  - tier               : unit price that applies once confirmed quantity reaches tier.minQuantity.
 */
import { toPercent } from "../lib/persian";

export const GROUP_BUY_STATUSES = [
  "draft",
  "active",
  "threshold_reached",
  "closed_successful",
  "expired_failed",
  "cancelled",
] as const;
export type GroupBuyStatus = (typeof GROUP_BUY_STATUSES)[number];

/** Stored status plus "upcoming" (derived: not started yet). */
export type DisplayStatus = GroupBuyStatus | "upcoming";

export interface PriceTier {
  minQuantity: number;
  unitPriceToman: number;
}

const MAX_PRICE_TOMAN = 2_000_000_000;

// ---------------------------------------------------------------- tiers

export type TierError =
  | "empty"
  | "invalid_number"
  | "first_tier_wrong_start"
  | "not_ascending"
  | "price_not_decreasing"
  | "exceeds_max_total_quantity";

/** Returns every rule that the tier list breaks (empty array = valid). */
export function validateTiers(
  tiers: readonly PriceTier[],
  options: { maxTotalQuantity?: number | null; firstTierMinQuantity?: number } = {},
): TierError[] {
  const errors = new Set<TierError>();
  if (tiers.length === 0) return ["empty"];

  for (const t of tiers) {
    if (
      !Number.isSafeInteger(t.minQuantity) ||
      t.minQuantity < 1 ||
      !Number.isSafeInteger(t.unitPriceToman) ||
      t.unitPriceToman < 1 ||
      t.unitPriceToman > MAX_PRICE_TOMAN
    ) {
      errors.add("invalid_number");
    }
  }
  if (errors.has("invalid_number")) return [...errors];

  // Group buys start at 1; offers start at the seller's minimum order quantity.
  if (tiers[0]?.minQuantity !== (options.firstTierMinQuantity ?? 1)) errors.add("first_tier_wrong_start");

  for (let i = 1; i < tiers.length; i++) {
    const prev = tiers[i - 1] as PriceTier;
    const cur = tiers[i] as PriceTier;
    if (cur.minQuantity <= prev.minQuantity) errors.add("not_ascending");
    if (cur.unitPriceToman >= prev.unitPriceToman) errors.add("price_not_decreasing");
  }

  const max = options.maxTotalQuantity;
  if (max != null && tiers.some((t) => t.minQuantity > max)) errors.add("exceeds_max_total_quantity");

  return [...errors];
}

function sortedTiers(tiers: readonly PriceTier[]): PriceTier[] {
  return [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);
}

/** The tier that applies right now: the highest tier whose minQuantity <= confirmed (at least the first). */
export function currentTier(tiers: readonly PriceTier[], confirmedQuantity: number): PriceTier {
  const list = sortedTiers(tiers);
  const first = list[0];
  if (!first) throw new RangeError("A group purchase needs at least one price tier.");
  const effective = Math.max(confirmedQuantity, 1);
  let result = first;
  for (const tier of list) if (tier.minQuantity <= effective) result = tier;
  return result;
}

/** The next (cheaper) tier not yet reached, or null when already on the last one. */
export function nextTier(tiers: readonly PriceTier[], confirmedQuantity: number): PriceTier | null {
  const effective = Math.max(confirmedQuantity, 1);
  return sortedTiers(tiers).find((t) => t.minQuantity > effective) ?? null;
}

// ---------------------------------------------------------------- progress & price

export function remainingToThreshold(minTotalQuantity: number, confirmedQuantity: number): number {
  return Math.max(0, minTotalQuantity - confirmedQuantity);
}

/** 0..100, based on CONFIRMED quantity only. */
export function progressPercent(confirmedQuantity: number, minTotalQuantity: number): number {
  return toPercent(confirmedQuantity, minTotalQuantity);
}

/**
 * Discount % versus the seller-declared reference price. Returns null unless the
 * reference price is really higher (never show a fake or zero discount).
 */
export function discountPercent(referencePriceToman: number | null, unitPriceToman: number): number | null {
  if (referencePriceToman == null || referencePriceToman <= unitPriceToman) return null;
  const pct = Math.round(((referencePriceToman - unitPriceToman) / referencePriceToman) * 100);
  return pct >= 1 ? pct : null;
}

export interface PriceSummary {
  unitPriceToman: number;
  quantity: number;
  subtotalToman: number;
  shippingFeeToman: number;
  totalToman: number;
}

/** Integer-only arithmetic. Shipping is a flat fee per buyer order. */
export function computeSummary(input: {
  unitPriceToman: number;
  quantity: number;
  shippingFeeToman: number;
}): PriceSummary {
  const { unitPriceToman, quantity, shippingFeeToman } = input;
  for (const [name, value] of Object.entries({ unitPriceToman, quantity, shippingFeeToman })) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer`);
  }
  if (quantity < 1) throw new RangeError("quantity must be at least 1");
  const subtotalToman = unitPriceToman * quantity;
  const totalToman = subtotalToman + shippingFeeToman;
  if (!Number.isSafeInteger(totalToman)) throw new RangeError("total is too large");
  return { unitPriceToman, quantity, subtotalToman, shippingFeeToman, totalToman };
}

// ---------------------------------------------------------------- status

export interface StatusInput {
  status: GroupBuyStatus;
  minTotalQuantity: number;
  confirmedQuantity: number;
  startsAt: Date;
  endsAt: Date;
}

/**
 * The status users should SEE, derived from stored data and the current time.
 * The stored status may lag behind (a daily job persists changes), so display
 * and join rules always use this function.
 */
export function effectiveStatus(input: StatusInput, now: Date): DisplayStatus {
  const { status } = input;
  if (status !== "active" && status !== "threshold_reached") return status;

  const t = now.getTime();
  if (t < input.startsAt.getTime()) return "upcoming";
  const reached = input.confirmedQuantity >= input.minTotalQuantity;
  if (t >= input.endsAt.getTime()) return reached ? "closed_successful" : "expired_failed";
  return reached ? "threshold_reached" : "active";
}

const TRANSITIONS: Record<GroupBuyStatus, readonly GroupBuyStatus[]> = {
  draft: ["active", "cancelled"],
  active: ["threshold_reached", "expired_failed", "cancelled"],
  // Back to "active" is possible if confirmations are withdrawn/refunded before the deadline.
  threshold_reached: ["active", "closed_successful", "cancelled"],
  closed_successful: [],
  expired_failed: [],
  cancelled: [],
};

export function canTransition(from: GroupBuyStatus, to: GroupBuyStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isTerminal(status: GroupBuyStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

/**
 * Status to persist once the deadline has passed, or null when nothing changes.
 * Used by the scheduled job. Idempotent: terminal statuses return null.
 */
export function statusAfterDeadline(input: StatusInput, now: Date): GroupBuyStatus | null {
  if (input.status !== "active" && input.status !== "threshold_reached") return null;
  if (now.getTime() < input.endsAt.getTime()) return null;
  return input.confirmedQuantity >= input.minTotalQuantity ? "closed_successful" : "expired_failed";
}

// ---------------------------------------------------------------- joining (interest)

export type InterestRefusal =
  | "not_open"
  | "not_started"
  | "ended"
  | "full"
  | "quantity_out_of_range"
  | "own_listing";

export type InterestCheck = { ok: true } | { ok: false; code: InterestRefusal };

/** May this user register (non-binding) interest right now? */
export function checkInterest(input: {
  displayStatus: DisplayStatus;
  quantity: number;
  minPerBuyer: number;
  maxPerBuyer: number | null;
  maxTotalQuantity: number | null;
  confirmedQuantity: number;
  isOwnListing: boolean;
}): InterestCheck {
  if (input.isOwnListing) return { ok: false, code: "own_listing" };

  switch (input.displayStatus) {
    case "upcoming":
      return { ok: false, code: "not_started" };
    case "closed_successful":
    case "expired_failed":
    case "cancelled":
      return { ok: false, code: "ended" };
    case "draft":
      return { ok: false, code: "not_open" };
    default:
      break;
  }

  if (input.maxTotalQuantity != null && input.confirmedQuantity >= input.maxTotalQuantity) {
    return { ok: false, code: "full" };
  }

  const { quantity } = input;
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < input.minPerBuyer ||
    (input.maxPerBuyer != null && quantity > input.maxPerBuyer)
  ) {
    return { ok: false, code: "quantity_out_of_range" };
  }
  return { ok: true };
}
