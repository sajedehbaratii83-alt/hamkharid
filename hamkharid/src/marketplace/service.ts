import "server-only";
import { cache } from "react";
import { createPgRateLimiter } from "@/auth/pg-store";
import { hashIdentifier } from "@/auth/otp";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { isProductionEnv } from "@/lib/env.schema";
import {
  getGroupBuyDetail,
  getParticipation,
  getStore,
  listCategories,
  listGroupBuys,
} from "./queries";
import { PAGE_SIZE, searchPatterns, type ListingParams } from "./params";
import type { Category, GroupBuyDetail, GroupBuySummary, Participation, StoreInfo } from "./types";

/** Demo rows are hidden in production even if someone seeded them by mistake. */
export function includeDemoData(): boolean {
  return !isProductionEnv(getEnv());
}

/** Search abuse protection: 60 text searches per minute per IP (only when a query is present). */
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

export type ListingResult =
  | { status: "ok"; items: GroupBuySummary[]; total: number; totalPages: number }
  | { status: "rate_limited" };

export async function getListing(params: ListingParams, ip: string): Promise<ListingResult> {
  if (!(await searchAllowed(params.q, ip))) return { status: "rate_limited" };
  const { items, total } = await listGroupBuys(getDb(), {
    now: new Date(),
    patterns: searchPatterns(params.q),
    categorySlug: params.categorySlug,
    freeShipping: params.freeShipping,
    sort: params.sort,
    limit: PAGE_SIZE,
    offset: (params.page - 1) * PAGE_SIZE,
    includeDemo: includeDemoData(),
  });
  return { status: "ok", items, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getFeatured(limit = 4): Promise<GroupBuySummary[]> {
  const { items } = await listGroupBuys(getDb(), {
    now: new Date(),
    patterns: [],
    categorySlug: null,
    freeShipping: false,
    sort: "most_progress",
    limit,
    offset: 0,
    includeDemo: includeDemoData(),
  });
  return items;
}

export async function getRelated(detail: GroupBuyDetail, limit = 4): Promise<GroupBuySummary[]> {
  const { items } = await listGroupBuys(getDb(), {
    now: new Date(),
    patterns: [],
    categorySlug: detail.categorySlug,
    excludeId: detail.id,
    freeShipping: false,
    sort: "ending_soon",
    limit,
    offset: 0,
    includeDemo: includeDemoData(),
  });
  return items;
}

/** Deduplicated per request (page + generateMetadata share one query). */
export const getGroupBuy = cache(async (id: string): Promise<GroupBuyDetail | null> => {
  return getGroupBuyDetail(getDb(), id, new Date(), includeDemoData());
});

export async function getCategories(): Promise<Category[]> {
  return listCategories(getDb());
}

export async function getMyParticipation(groupBuyId: string, userId: string): Promise<Participation | null> {
  return getParticipation(getDb(), groupBuyId, userId);
}

export async function getStoreWithGroupBuys(
  slug: string,
  page: number,
): Promise<{ store: StoreInfo; items: GroupBuySummary[]; total: number; totalPages: number } | null> {
  const sql = getDb();
  const store = await getStore(sql, slug);
  if (!store) return null;
  const { items, total } = await listGroupBuys(sql, {
    now: new Date(),
    patterns: [],
    categorySlug: null,
    sellerSlug: slug,
    freeShipping: false,
    sort: "ending_soon",
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    includeDemo: includeDemoData(),
  });
  return { store, items, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
