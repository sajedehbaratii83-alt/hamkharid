import type { DeliveryMethod, OfferEvaluation, OfferStatus, RequestDisplayStatus, RequestStatus, Unit, Urgency } from "../domain/request";
import type { PriceTier } from "../domain/group-buy";

export interface RequestSummary {
  id: string;
  title: string;
  categoryName: string;
  categorySlug: string;
  brand: string | null;
  quantity: number;
  unit: Unit;
  targetUnitPriceToman: number | null;
  maxUnitPriceToman: number | null;
  deliveryCity: string;
  neededWithinDays: number;
  urgency: Urgency;
  status: RequestStatus;
  displayStatus: RequestDisplayStatus;
  expiresAt: Date;
  createdAt: Date;
  /** creator quantity + active supporters */
  demandQuantity: number;
  /** creator + active supporters (people) */
  buyerCount: number;
  /** Live (submitted, unexpired) offers. Only the COUNT is public. */
  activeOfferCount: number;
  /** Set when the viewer is a seller who already made an offer. */
  myOfferStatus: OfferStatus | null;
  isDemo: boolean;
}

export interface RequestDetail extends RequestSummary {
  model: string | null;
  referenceUrl: string | null;
  description: string;
  notes: string;
  flexibleQuantity: boolean;
  priceNegotiable: boolean;
  deliveryMethod: DeliveryMethod;
  buyerUserId: string;
  selectedOfferId: string | null;
  closedAt: Date | null;
}

export interface OfferView {
  id: string;
  requestId: string;
  sellerProfileId: string;
  sellerName: string;
  sellerSlug: string;
  sellerCity: string | null;
  sellerSince: Date;
  minQuantity: number;
  availableQuantity: number;
  tiers: PriceTier[];
  shippingFeeToman: number;
  deliveryDays: number;
  warrantyMonths: number | null;
  terms: string;
  status: OfferStatus;
  version: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
  isSelected: boolean;
}

export interface OfferWithEvaluation extends OfferView {
  evaluation: OfferEvaluation;
}

export interface MyRequestRow {
  id: string;
  title: string;
  status: RequestStatus;
  displayStatus: RequestDisplayStatus;
  quantity: number;
  unit: Unit;
  expiresAt: Date;
  createdAt: Date;
  activeOfferCount: number;
  demandQuantity: number;
}

export interface MyOfferRow {
  offerId: string;
  requestId: string;
  requestTitle: string;
  requestStatus: RequestStatus;
  status: OfferStatus;
  isSelected: boolean;
  expiresAt: Date;
  updatedAt: Date;
}

export interface SellerIdentity {
  sellerProfileId: string;
  verified: boolean;
  hasSellerRole: boolean;
}
