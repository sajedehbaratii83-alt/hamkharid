import { isCity } from "../domain/cities";
import type { OfferSort } from "../domain/request";
import { normalizeDigits } from "../lib/persian";
import { MAX_PAGE, MAX_QUERY_LENGTH } from "../marketplace/params";

export const REQUEST_SORTS = ["newest", "ending_soon", "most_demand"] as const;
export type RequestSort = (typeof REQUEST_SORTS)[number];
export const DEFAULT_REQUEST_SORT: RequestSort = "newest";
export const REQUEST_PAGE_SIZE = 10;

export interface RequestListingParams {
  q: string;
  categorySlug: string | null;
  city: string | null;
  sort: RequestSort;
  page: number;
}

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function parseRequestListingParams(raw: Raw): RequestListingParams {
  const q = (first(raw.q) ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);

  const rawCategory = first(raw.category)?.trim() ?? "";
  const categorySlug = rawCategory.length <= 60 && SLUG.test(rawCategory) ? rawCategory : null;

  const rawCity = first(raw.city)?.trim() ?? "";
  const city = isCity(rawCity) ? rawCity : null;

  const rawSort = first(raw.sort);
  const sort = (REQUEST_SORTS as readonly string[]).includes(rawSort ?? "") ? (rawSort as RequestSort) : DEFAULT_REQUEST_SORT;

  const pageText = normalizeDigits(first(raw.page) ?? "").trim();
  const parsed = /^\d{1,6}$/.test(pageText) ? Number(pageText) : 1;
  const page = Math.min(MAX_PAGE, Math.max(1, parsed));

  return { q, categorySlug, city, sort, page };
}

export function requestListingHref(current: RequestListingParams, overrides: Partial<RequestListingParams> = {}): string {
  const p = { ...current, ...overrides };
  const params = new URLSearchParams();
  if (p.q) params.set("q", p.q);
  if (p.categorySlug) params.set("category", p.categorySlug);
  if (p.city) params.set("city", p.city);
  if (p.sort !== DEFAULT_REQUEST_SORT) params.set("sort", p.sort);
  if (p.page > 1) params.set("page", String(p.page));
  const query = params.toString();
  return query ? `/requests?${query}` : "/requests";
}

const OFFER_SORTS: readonly OfferSort[] = ["price_asc", "total_asc", "delivery_asc"];
export function parseOfferSort(value: string | string[] | undefined): OfferSort {
  const v = first(value);
  return (OFFER_SORTS as readonly string[]).includes(v ?? "") ? (v as OfferSort) : "total_asc";
}
