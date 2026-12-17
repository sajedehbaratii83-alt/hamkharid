import { z } from "zod";
import { currentTier, discountPercent, effectiveStatus, nextTier, progressPercent, type GroupBuyStatus } from "../domain/group-buy";
import type { GroupBuyDetail, GroupBuySummary, MediaItem } from "./types";

const tiersSchema = z
  .array(z.object({ minQuantity: z.number().int(), unitPriceToman: z.number().int() }))
  .min(1);
const specsSchema = z.array(z.object({ label: z.string(), value: z.string() }));
const mediaSchema = z.array(
  z.object({
    // https URL (seller upload) or one of the local demo pictures in /public/demo (same rule as the database CHECK)
    url: z.string().refine((u) => u.startsWith("https://") || /^\/demo\/[a-z0-9-]+\.jpg$/.test(u)),
    alt: z.string().min(1),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
  }),
);

/** Raw row of the list/detail queries (snake_case, as returned by PostgreSQL). */
export interface SummaryRow {
  id: string;
  title: string;
  brand: string | null;
  category_name: string;
  category_slug: string;
  seller_name: string;
  seller_slug: string;
  image_url: string | null;
  image_alt: string | null;
  status: GroupBuyStatus;
  min_total_quantity: number;
  max_total_quantity: number | null;
  confirmed_qty: number;
  confirmed_buyers: number;
  tiers: unknown;
  reference_price_toman: number | null;
  shipping_fee_toman: number;
  starts_at: Date;
  ends_at: Date;
  is_demo: boolean;
}

export interface DetailRow extends SummaryRow {
  model: string | null;
  description: string;
  specs: unknown;
  warranty_months: number | null;
  media: unknown;
  min_per_buyer: number;
  max_per_buyer: number | null;
  delivery_days_min: number | null;
  delivery_days_max: number | null;
  coverage: string | null;
  interested_qty: number;
  interested_buyers: number;
  seller_city: string | null;
  seller_description: string | null;
  seller_since: Date;
}

export function mapSummaryRow(row: SummaryRow, now: Date): GroupBuySummary {
  // Corrupt tier data must fail loudly: a wrong price is worse than an error page.
  const tiers = tiersSchema.parse(row.tiers);
  const confirmed = row.confirmed_qty;
  const tier = currentTier(tiers, confirmed);

  return {
    id: row.id,
    title: row.title,
    brand: row.brand,
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    sellerName: row.seller_name,
    sellerSlug: row.seller_slug,
    imageUrl: row.image_url,
    imageAlt: row.image_alt,
    status: row.status,
    displayStatus: effectiveStatus(
      {
        status: row.status,
        minTotalQuantity: row.min_total_quantity,
        confirmedQuantity: confirmed,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      },
      now,
    ),
    minTotalQuantity: row.min_total_quantity,
    maxTotalQuantity: row.max_total_quantity,
    confirmedQuantity: confirmed,
    confirmedBuyers: row.confirmed_buyers,
    tiers,
    currentUnitPriceToman: tier.unitPriceToman,
    nextTier: nextTier(tiers, confirmed),
    referencePriceToman: row.reference_price_toman,
    discountPercent: discountPercent(row.reference_price_toman, tier.unitPriceToman),
    shippingFeeToman: row.shipping_fee_toman,
    progressPercent: progressPercent(confirmed, row.min_total_quantity),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    isDemo: row.is_demo,
  };
}

export function mapDetailRow(row: DetailRow, now: Date): GroupBuyDetail {
  const summary = mapSummaryRow(row, now);
  const specs = specsSchema.safeParse(row.specs);
  const media = mediaSchema.safeParse(row.media);

  return {
    ...summary,
    model: row.model,
    description: row.description,
    specs: specs.success ? specs.data : [],
    warrantyMonths: row.warranty_months,
    media: media.success ? (media.data as MediaItem[]) : [],
    minPerBuyer: row.min_per_buyer,
    maxPerBuyer: row.max_per_buyer,
    deliveryDaysMin: row.delivery_days_min,
    deliveryDaysMax: row.delivery_days_max,
    coverage: row.coverage,
    interestedQuantity: row.interested_qty,
    interestedBuyers: row.interested_buyers,
    seller: {
      name: row.seller_name,
      slug: row.seller_slug,
      city: row.seller_city,
      description: row.seller_description,
      memberSince: row.seller_since,
    },
  };
}
