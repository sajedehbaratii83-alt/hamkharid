/**
 * Server-side validation of the request and offer forms. Input comes from FormData (strings),
 * so numbers are parsed here (Persian/Arabic digits and thousands separators are accepted).
 * Every failure is a short error CODE per field, mapped to Persian text in the UI.
 */
import { parseWholeNumber } from "../lib/persian";
import { isCity } from "./cities";
import { validateTiers, type PriceTier } from "./group-buy";
import {
  DELIVERY_METHODS,
  MAX_OFFER_TIERS,
  NEEDED_WITHIN_DAYS,
  OFFER_VALIDITY_DAYS,
  REQUEST_EXPIRY_DAYS,
  UNITS,
  URGENCY_LEVELS,
  type DeliveryMethod,
  type Unit,
  type Urgency,
} from "./request";

export type FieldErrorCode =
  | "required"
  | "too_short"
  | "too_long"
  | "invalid"
  | "out_of_range"
  | "price_order"
  | "tier_order"
  | "min_above_available";

export type FieldErrors = Record<string, FieldErrorCode>;

/** What we need from FormData (also easy to fake in tests). */
export interface FormLike {
  get(name: string): unknown;
  getAll(name: string): unknown[];
}

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const MAX_PRICE = 2_000_000_000;

/** Normalize line breaks, drop control characters, trim. Never trusts non-strings. */
export function cleanText(input: unknown): string {
  return typeof input === "string" ? input.replace(/\r\n?/g, "\n").replace(CONTROL, "").trim() : "";
}

export class Collector {
  errors: FieldErrors = {};
  fail(field: string, code: FieldErrorCode) {
    this.errors[field] ??= code;
  }
  get ok() {
    return Object.keys(this.errors).length === 0;
  }
}

export function text(c: Collector, form: FormLike, field: string, opts: { min?: number; max: number; required?: boolean }): string {
  const value = cleanText(form.get(field));
  if (value === "") {
    if (opts.required) c.fail(field, "required");
    return "";
  }
  if (opts.min && value.length < opts.min) c.fail(field, "too_short");
  if (value.length > opts.max) c.fail(field, "too_long");
  return value;
}

export function whole(c: Collector, raw: unknown, field: string, min: number, max: number): number | null {
  const value = cleanText(raw);
  if (value === "") {
    c.fail(field, "required");
    return null;
  }
  const n = parseWholeNumber(value);
  if (n === null) {
    c.fail(field, "invalid");
    return null;
  }
  if (n < min || n > max) {
    c.fail(field, "out_of_range");
    return null;
  }
  return n;
}

export function optionalWhole(c: Collector, raw: unknown, field: string, min: number, max: number): number | null {
  return cleanText(raw) === "" ? null : whole(c, raw, field, min, max);
}

export function oneOf<T extends string>(c: Collector, raw: unknown, field: string, allowed: readonly T[], fallback?: T): T {
  const value = cleanText(raw);
  if (value === "" && fallback !== undefined) return fallback;
  if ((allowed as readonly string[]).includes(value)) return value as T;
  c.fail(field, value === "" ? "required" : "invalid");
  return (fallback ?? allowed[0]) as T;
}

function oneOfNumber(c: Collector, raw: unknown, field: string, allowed: readonly number[], fallback?: number): number {
  const value = cleanText(raw);
  if (value === "" && fallback !== undefined) return fallback;
  const n = parseWholeNumber(value);
  if (n !== null && allowed.includes(n)) return n;
  c.fail(field, value === "" ? "required" : "invalid");
  return fallback ?? (allowed[0] as number);
}

export function checkbox(raw: unknown): boolean {
  const v = cleanText(raw);
  return v === "on" || v === "1" || v === "true";
}

/** https only, no embedded credentials, must look like a real host. */
function secureUrl(c: Collector, raw: unknown, field: string): string | null {
  const value = cleanText(raw);
  if (value === "") return null;
  if (value.length > 500) {
    c.fail(field, "too_long");
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) throw new Error("bad");
    return url.toString();
  } catch {
    c.fail(field, "invalid");
    return null;
  }
}

// ---------------------------------------------------------------- request

export interface RequestInput {
  title: string;
  categorySlug: string;
  brand: string | null;
  model: string | null;
  referenceUrl: string | null;
  description: string;
  notes: string;
  quantity: number;
  unit: Unit;
  flexibleQuantity: boolean;
  targetUnitPriceToman: number | null;
  maxUnitPriceToman: number | null;
  priceNegotiable: boolean;
  deliveryCity: string;
  deliveryMethod: DeliveryMethod;
  neededWithinDays: number;
  urgency: Urgency;
  expiresInDays: number;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function parseRequestForm(form: FormLike): { ok: true; data: RequestInput } | { ok: false; errors: FieldErrors } {
  const c = new Collector();

  const title = text(c, form, "title", { min: 3, max: 150, required: true });
  const categorySlug = cleanText(form.get("categorySlug"));
  if (categorySlug === "") c.fail("categorySlug", "required");
  else if (categorySlug.length > 60 || !SLUG.test(categorySlug)) c.fail("categorySlug", "invalid");

  const brand = text(c, form, "brand", { max: 60 });
  const model = text(c, form, "model", { max: 60 });
  const referenceUrl = secureUrl(c, form.get("referenceUrl"), "referenceUrl");
  const description = text(c, form, "description", { max: 500 });
  const notes = text(c, form, "notes", { max: 1000 });

  const quantity = whole(c, form.get("quantity"), "quantity", 1, 100_000);
  const unit = oneOf(c, form.get("unit"), "unit", UNITS, "piece");

  const targetUnitPriceToman = optionalWhole(c, form.get("targetUnitPrice"), "targetUnitPrice", 1, MAX_PRICE);
  const maxUnitPriceToman = optionalWhole(c, form.get("maxUnitPrice"), "maxUnitPrice", 1, MAX_PRICE);
  if (targetUnitPriceToman !== null && maxUnitPriceToman !== null && maxUnitPriceToman < targetUnitPriceToman) {
    c.fail("maxUnitPrice", "price_order");
  }

  const deliveryCity = cleanText(form.get("deliveryCity"));
  if (deliveryCity === "") c.fail("deliveryCity", "required");
  else if (!isCity(deliveryCity)) c.fail("deliveryCity", "invalid");

  const deliveryMethod = oneOf(c, form.get("deliveryMethod"), "deliveryMethod", DELIVERY_METHODS, "shipping");
  const neededWithinDays = oneOfNumber(c, form.get("neededWithinDays"), "neededWithinDays", NEEDED_WITHIN_DAYS);
  const urgency = oneOf(c, form.get("urgency"), "urgency", URGENCY_LEVELS, "normal");
  const expiresInDays = oneOfNumber(c, form.get("expiresInDays"), "expiresInDays", REQUEST_EXPIRY_DAYS, 14);

  if (!c.ok || quantity === null) return { ok: false, errors: c.errors };

  return {
    ok: true,
    data: {
      title,
      categorySlug,
      brand: brand || null,
      model: model || null,
      referenceUrl,
      description,
      notes,
      quantity,
      unit,
      flexibleQuantity: checkbox(form.get("flexibleQuantity")),
      targetUnitPriceToman,
      maxUnitPriceToman,
      priceNegotiable: checkbox(form.get("priceNegotiable")),
      deliveryCity,
      deliveryMethod,
      neededWithinDays,
      urgency,
      expiresInDays,
    },
  };
}

// ---------------------------------------------------------------- offer

export interface OfferInput {
  minQuantity: number;
  availableQuantity: number;
  tiers: PriceTier[];
  shippingFeeToman: number;
  deliveryDays: number;
  warrantyMonths: number | null;
  validityDays: number;
  terms: string;
}

export function parseOfferForm(form: FormLike): { ok: true; data: OfferInput } | { ok: false; errors: FieldErrors } {
  const c = new Collector();

  const minQuantity = whole(c, form.get("minQuantity"), "minQuantity", 1, 100_000);
  const availableQuantity = whole(c, form.get("availableQuantity"), "availableQuantity", 1, 1_000_000);
  if (minQuantity !== null && availableQuantity !== null && availableQuantity < minQuantity) {
    c.fail("availableQuantity", "min_above_available");
  }
  const basePrice = whole(c, form.get("baseUnitPrice"), "baseUnitPrice", 1, MAX_PRICE);

  // Optional extra volume tiers (pairs of "from quantity" / "unit price").
  const mins = form.getAll("tierMin");
  const prices = form.getAll("tierPrice");
  const extras: PriceTier[] = [];
  const rows = Math.max(mins.length, prices.length);
  if (rows > MAX_OFFER_TIERS - 1) c.fail("tiers", "too_long");
  for (let i = 0; i < Math.min(rows, MAX_OFFER_TIERS - 1); i++) {
    const rawMin = cleanText(mins[i]);
    const rawPrice = cleanText(prices[i]);
    if (rawMin === "" && rawPrice === "") continue;
    const m = rawMin === "" ? null : parseWholeNumber(rawMin);
    const p = rawPrice === "" ? null : parseWholeNumber(rawPrice);
    if (m === null || p === null) {
      c.fail("tiers", "invalid");
      continue;
    }
    extras.push({ minQuantity: m, unitPriceToman: p });
  }

  const shippingFeeToman = whole(c, form.get("shippingFee"), "shippingFee", 0, MAX_PRICE);
  const deliveryDays = whole(c, form.get("deliveryDays"), "deliveryDays", 1, 90);
  const warrantyMonths = optionalWhole(c, form.get("warrantyMonths"), "warrantyMonths", 0, 120);
  const validityDays = oneOfNumber(c, form.get("validityDays"), "validityDays", OFFER_VALIDITY_DAYS, 3);
  const terms = text(c, form, "terms", { max: 1000 });

  let tiers: PriceTier[] = [];
  if (minQuantity !== null && basePrice !== null) {
    tiers = [{ minQuantity, unitPriceToman: basePrice }, ...extras.sort((a, b) => a.minQuantity - b.minQuantity)];
    if (!("tiers" in c.errors)) {
      const problems = validateTiers(tiers, {
        firstTierMinQuantity: minQuantity,
        maxTotalQuantity: availableQuantity,
      });
      if (problems.includes("exceeds_max_total_quantity")) c.fail("tiers", "out_of_range");
      else if (problems.includes("invalid_number")) c.fail("tiers", "out_of_range");
      else if (problems.length > 0) c.fail("tiers", "tier_order");
    }
  }

  if (!c.ok || minQuantity === null || availableQuantity === null || shippingFeeToman === null || deliveryDays === null) {
    return { ok: false, errors: c.errors };
  }
  return {
    ok: true,
    data: { minQuantity, availableQuantity, tiers, shippingFeeToman, deliveryDays, warrantyMonths, validityDays, terms },
  };
}
