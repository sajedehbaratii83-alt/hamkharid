import type { DisplayStatus, GroupBuyStatus, PriceTier } from "../domain/group-buy";

export interface GroupBuySummary {
  id: string;
  title: string;
  brand: string | null;
  categoryName: string;
  categorySlug: string;
  sellerName: string;
  sellerSlug: string;
  imageUrl: string | null;
  imageAlt: string | null;
  status: GroupBuyStatus;
  displayStatus: DisplayStatus;
  minTotalQuantity: number;
  maxTotalQuantity: number | null;
  /** Only CONFIRMED quantity. */
  confirmedQuantity: number;
  confirmedBuyers: number;
  tiers: PriceTier[];
  currentUnitPriceToman: number;
  nextTier: PriceTier | null;
  referencePriceToman: number | null;
  discountPercent: number | null;
  shippingFeeToman: number;
  progressPercent: number;
  startsAt: Date;
  endsAt: Date;
  isDemo: boolean;
}

export interface MediaItem {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

export interface GroupBuyDetail extends GroupBuySummary {
  model: string | null;
  description: string;
  specs: { label: string; value: string }[];
  warrantyMonths: number | null;
  media: MediaItem[];
  minPerBuyer: number;
  maxPerBuyer: number | null;
  deliveryDaysMin: number | null;
  deliveryDaysMax: number | null;
  coverage: string | null;
  /** Non-binding interest. Never counted toward the threshold. */
  interestedQuantity: number;
  interestedBuyers: number;
  seller: { name: string; slug: string; city: string | null; description: string | null; memberSince: Date };
}

export interface StoreInfo {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  description: string | null;
  memberSince: Date;
}

export interface Category {
  slug: string;
  name: string;
}

export interface Participation {
  status: "interested" | "confirmed" | "withdrawn";
  quantity: number;
}
