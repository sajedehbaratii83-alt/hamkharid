import "server-only";
import { cache } from "react";
import { getDb } from "@/db/client";
import { evaluateOffer, type Viewer } from "@/domain/request";
import { searchPatterns } from "@/marketplace/params";
import { includeDemoData } from "@/marketplace/service";
import { createPgRateLimiter } from "@/auth/pg-store";
import { hashIdentifier } from "@/auth/otp";
import { getEnv } from "@/lib/env";
import {
  getMySupport,
  getOwnOffer,
  getRequestDetail,
  getSellerIdentity,
  listMyOffers,
  listMyRequests,
  listOffersForOwner,
  listOpenRequests,
} from "./queries";
import { REQUEST_PAGE_SIZE, type RequestListingParams } from "./params";
import type { MyOfferRow, MyRequestRow, OfferView, OfferWithEvaluation, RequestDetail, RequestSummary, SellerIdentity } from "./types";

export type RequestListingResult =
  | { status: "ok"; items: RequestSummary[]; total: number; totalPages: number }
  | { status: "rate_limited" };

/** Brake on text searches: 60/minute/IP (same policy as the group-buy search). */
async function searchAllowed(q: string, ip: string): Promise<boolean> {
  if (!q) return true;
  const secret = getEnv().OTP_HASH_SECRET;
  if (!secret) return true;
  const result = await createPgRateLimiter(getDb()).hit(
    `search:ip:${hashIdentifier(secret, "ip", ip)}`,
    { limit: 60, windowSec: 60 },
    new Date(),
  );
  return result.allowed;
}

export async function getSellerForUser(userId: string | null): Promise<SellerIdentity | null> {
  return userId ? getSellerIdentity(getDb(), userId) : null;
}

export async function getRequestsListing(
  params: RequestListingParams,
  ip: string,
  viewerUserId: string | null,
): Promise<RequestListingResult> {
  if (!(await searchAllowed(params.q, ip))) return { status: "rate_limited" };
  const seller = await getSellerForUser(viewerUserId);
  const { items, total } = await listOpenRequests(getDb(), {
    now: new Date(),
    patterns: searchPatterns(params.q),
    categorySlug: params.categorySlug,
    city: params.city,
    sort: params.sort,
    limit: REQUEST_PAGE_SIZE,
    offset: (params.page - 1) * REQUEST_PAGE_SIZE,
    includeDemo: includeDemoData(),
    viewerSellerId: seller?.sellerProfileId ?? null,
  });
  return { status: "ok", items, total, totalPages: Math.max(1, Math.ceil(total / REQUEST_PAGE_SIZE)) };
}

export interface RequestPageData {
  request: RequestDetail;
  viewer: Viewer;
  isOwner: boolean;
  /** Only for the owner. */
  offers: OfferWithEvaluation[];
  /** Only for a seller: their own offer on this request. */
  myOffer: OfferView | null;
  /** Only for a non-owner logged-in user: their own supported quantity. */
  mySupportQuantity: number | null;
}

/** Everything the request page needs, decided by WHO is looking (offers stay confidential). */
export async function loadRequestPage(id: string, userId: string | null): Promise<RequestPageData | null> {
  const sql = getDb();
  const now = new Date();
  const seller = await getSellerForUser(userId);

  const request = await getRequestDetail(sql, {
    id,
    now,
    includeDemo: includeDemoData(),
    viewerUserId: userId,
    viewerSellerId: seller?.sellerProfileId ?? null,
  });
  if (!request) return null;

  const isOwner = userId !== null && request.buyerUserId === userId;
  const viewer: Viewer = isOwner
    ? { kind: "owner" }
    : seller
      ? { kind: "seller", verified: seller.verified && seller.hasSellerRole }
      : userId
        ? { kind: "user" }
        : { kind: "guest" };

  let offers: OfferWithEvaluation[] = [];
  if (isOwner && userId) {
    const list = await listOffersForOwner(sql, { requestId: id, ownerUserId: userId, now });
    offers = list.map((offer) => ({
      ...offer,
      evaluation: evaluateOffer(
        {
          tiers: offer.tiers,
          minQuantity: offer.minQuantity,
          availableQuantity: offer.availableQuantity,
          shippingFeeToman: offer.shippingFeeToman,
        },
        request.demandQuantity,
      ),
    }));
  }

  const myOffer = !isOwner && seller ? await getOwnOffer(sql, { requestId: id, sellerProfileId: seller.sellerProfileId }) : null;
  const mySupport = !isOwner && userId ? await getMySupport(sql, { requestId: id, userId }) : null;

  return { request, viewer, isOwner, offers, myOffer, mySupportQuantity: mySupport?.quantity ?? null };
}

/** Metadata only: public data, no viewer. Deduplicated per request. */
export const getPublicRequest = cache(async (id: string): Promise<RequestDetail | null> => {
  return getRequestDetail(getDb(), {
    id,
    now: new Date(),
    includeDemo: includeDemoData(),
    viewerUserId: null,
    viewerSellerId: null,
  });
});

export async function getMyRequests(userId: string): Promise<MyRequestRow[]> {
  return listMyRequests(getDb(), { userId, now: new Date() });
}

export async function getMyOffers(userId: string): Promise<{ seller: SellerIdentity | null; offers: MyOfferRow[] }> {
  const seller = await getSellerForUser(userId);
  if (!seller) return { seller: null, offers: [] };
  return { seller, offers: await listMyOffers(getDb(), { sellerProfileId: seller.sellerProfileId }) };
}

/** Used by the edit page: the request as its owner sees it, or null. */
export async function getOwnRequestForEdit(id: string, userId: string): Promise<RequestDetail | null> {
  const request = await getRequestDetail(getDb(), {
    id,
    now: new Date(),
    includeDemo: includeDemoData(),
    viewerUserId: userId,
    viewerSellerId: null,
  });
  return request && request.buyerUserId === userId ? request : null;
}

