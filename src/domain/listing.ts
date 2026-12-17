/**
 * The seller's "new group buy" form. Pure parsing + the rules that every entry point must share.
 * Money is whole toman. The seller chooses a DURATION in days (starts now) instead of typing calendar dates,
 * so no date picker is needed and the Jalali requirement cannot be violated by a text field.
 */
import { Collector, cleanText, optionalWhole, text, whole, type FieldErrors, type FormLike } from "./request.schema";
import { validateTiers, type PriceTier } from "./group-buy";

export const MAX_TIER_ROWS = 4;
export const MAX_DURATION_DAYS = 60;
export const MAX_ACTIVE_LISTINGS_PER_SELLER = 20;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_PRICE = 2_000_000_000;

export interface ListingInput {
  product: {
    title: string;
    brand: string | null;
    model: string | null;
    categorySlug: string;
    description: string;
    warrantyMonths: number | null;
  };
  group: {
    durationDays: number;
    minTotalQuantity: number;
    maxTotalQuantity: number | null;
    minPerBuyer: number;
    maxPerBuyer: number | null;
    shippingFeeToman: number;
    deliveryDaysMin: number | null;
    deliveryDaysMax: number | null;
    coverage: string | null;
    referencePriceToman: number | null;
    tiers: PriceTier[];
  };
}

export function parseListingForm(form: FormLike): { ok: true; data: ListingInput } | { ok: false; errors: FieldErrors } {
  const c = new Collector();

  const title = text(c, form, "title", { min: 3, max: 150, required: true });
  const brand = text(c, form, "brand", { max: 60 });
  const model = text(c, form, "model", { max: 60 });
  const description = text(c, form, "description", { min: 10, max: 5000, required: true });
  const coverage = text(c, form, "coverage", { max: 120 });
  const warrantyMonths = optionalWhole(c, form.get("warrantyMonths"), "warrantyMonths", 0, 120);

  const categorySlug = cleanText(form.get("categorySlug"));
  if (categorySlug === "") c.fail("categorySlug", "required");
  else if (categorySlug.length > 60 || !SLUG.test(categorySlug)) c.fail("categorySlug", "invalid");

  const durationDays = whole(c, form.get("durationDays"), "durationDays", 1, MAX_DURATION_DAYS);
  const minTotal = whole(c, form.get("minTotalQuantity"), "minTotalQuantity", 1, 1_000_000);
  const maxTotal = optionalWhole(c, form.get("maxTotalQuantity"), "maxTotalQuantity", 1, 1_000_000);
  const minPerBuyer = cleanText(form.get("minPerBuyer")) === "" ? 1 : whole(c, form.get("minPerBuyer"), "minPerBuyer", 1, 10_000);
  const maxPerBuyer = optionalWhole(c, form.get("maxPerBuyer"), "maxPerBuyer", 1, 10_000);
  const shipping = cleanText(form.get("shippingFeeToman")) === "" ? 0 : whole(c, form.get("shippingFeeToman"), "shippingFeeToman", 0, MAX_PRICE);
  const dMin = optionalWhole(c, form.get("deliveryDaysMin"), "deliveryDaysMin", 0, 365);
  const dMax = optionalWhole(c, form.get("deliveryDaysMax"), "deliveryDaysMax", 0, 365);
  const reference = optionalWhole(c, form.get("referencePriceToman"), "referencePriceToman", 1, MAX_PRICE);

  if (minTotal !== null && maxTotal !== null && maxTotal < minTotal) c.fail("maxTotalQuantity", "out_of_range");
  if (minPerBuyer !== null && maxPerBuyer !== null && maxPerBuyer < minPerBuyer) c.fail("maxPerBuyer", "out_of_range");
  if ((dMin === null) !== (dMax === null)) c.fail(dMin === null ? "deliveryDaysMin" : "deliveryDaysMax", "required");
  else if (dMin !== null && dMax !== null && dMin > dMax) c.fail("deliveryDaysMax", "out_of_range");

  // Price tiers: row 1 always starts at quantity 1. Fully empty rows are ignored; half-filled rows are an error.
  const tiers: PriceTier[] = [];
  for (let i = 1; i <= MAX_TIER_ROWS; i++) {
    const minRaw = i === 1 ? "1" : cleanText(form.get(`tier${i}Min`));
    const priceRaw = cleanText(form.get(`tier${i}Price`));
    if (i > 1 && minRaw === "" && priceRaw === "") continue;
    const minQuantity = i === 1 ? 1 : whole(c, minRaw, `tier${i}Min`, 1, 1_000_000);
    const unitPriceToman = whole(c, priceRaw, `tier${i}Price`, 1, MAX_PRICE);
    if (minQuantity !== null && unitPriceToman !== null) tiers.push({ minQuantity, unitPriceToman });
  }
  if (c.ok) {
    const problems = validateTiers(tiers, { maxTotalQuantity: maxTotal });
    if (problems.includes("not_ascending") || problems.includes("price_not_decreasing")) c.fail("tiers", "tier_order");
    else if (problems.includes("exceeds_max_total_quantity")) c.fail("tiers", "out_of_range");
    else if (problems.length > 0) c.fail("tiers", "invalid");
  }
  // The group succeeds at minTotalQuantity: a reference price lower than the best price would be a lie.
  if (c.ok && reference !== null && tiers.length > 0) {
    const top = Math.max(...tiers.map((t) => t.unitPriceToman));
    if (reference <= top) c.fail("referencePriceToman", "price_order");
  }

  if (!c.ok || durationDays === null || minTotal === null || minPerBuyer === null || shipping === null) {
    return { ok: false, errors: c.errors };
  }
  return {
    ok: true,
    data: {
      product: {
        title,
        brand: brand || null,
        model: model || null,
        categorySlug,
        description,
        warrantyMonths,
      },
      group: {
        durationDays,
        minTotalQuantity: minTotal,
        maxTotalQuantity: maxTotal,
        minPerBuyer,
        maxPerBuyer,
        shippingFeeToman: shipping,
        deliveryDaysMin: dMin,
        deliveryDaysMax: dMax,
        coverage: coverage || null,
        referencePriceToman: reference,
        tiers,
      },
    },
  };
}

export function listingWindow(now: Date, durationDays: number): { startsAt: Date; endsAt: Date } {
  return { startsAt: now, endsAt: new Date(now.getTime() + durationDays * 86_400_000) };
}
