/**
 * Parsing and sanitizing of listing/search URL parameters. Everything that comes from
 * the URL is untrusted: it is clamped, whitelisted or rejected here before touching SQL.
 */
import { normalizeDigits, normalizeSearchText } from "../lib/persian";

export const SORT_OPTIONS = ["ending_soon", "newest", "most_progress", "price_asc", "price_desc"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];
export const DEFAULT_SORT: SortOption = "ending_soon";

export const PAGE_SIZE = 12;
export const MAX_PAGE = 200;
export const MAX_QUERY_LENGTH = 80;
export const MAX_TOKENS = 4;
export const MAX_TOKEN_LENGTH = 40;

export interface ListingParams {
  q: string;
  categorySlug: string | null;
  sort: SortOption;
  freeShipping: boolean;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function parseListingParams(raw: RawParams): ListingParams {
  const q = (first(raw.q) ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);

  const rawCategory = first(raw.category)?.trim() ?? "";
  const categorySlug = rawCategory.length <= 60 && SLUG.test(rawCategory) ? rawCategory : null;

  const rawSort = first(raw.sort);
  const sort = (SORT_OPTIONS as readonly string[]).includes(rawSort ?? "") ? (rawSort as SortOption) : DEFAULT_SORT;

  const freeShipping = first(raw.free) === "1";

  const pageText = normalizeDigits(first(raw.page) ?? "").trim();
  const parsedPage = /^\d{1,6}$/.test(pageText) ? Number(pageText) : 1;
  const page = Math.min(MAX_PAGE, Math.max(1, parsedPage));

  return { q, categorySlug, sort, freeShipping, page };
}

/** Escape LIKE wildcards so user input is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Text stored in products.search_text (search only; original text is never altered). */
export function buildSearchText(parts: ReadonlyArray<string | null | undefined>): string {
  return normalizeSearchText(parts.filter(Boolean).join(" "));
}

/** "%token%" patterns for ILIKE: at most MAX_TOKENS tokens, all must match (AND). */
export function searchPatterns(q: string): string[] {
  const tokens = normalizeSearchText(q)
    .split(" ")
    .map((t) => t.slice(0, MAX_TOKEN_LENGTH))
    .filter((t) => t.length > 0);
  return [...new Set(tokens)].slice(0, MAX_TOKENS).map((t) => `%${escapeLike(t)}%`);
}

/** Build a /group-buys URL, omitting default values to keep links clean. */
export function listingHref(current: ListingParams, overrides: Partial<ListingParams> = {}): string {
  const p = { ...current, ...overrides };
  const params = new URLSearchParams();
  if (p.q) params.set("q", p.q);
  if (p.categorySlug) params.set("category", p.categorySlug);
  if (p.sort !== DEFAULT_SORT) params.set("sort", p.sort);
  if (p.freeShipping) params.set("free", "1");
  if (p.page > 1) params.set("page", String(p.page));
  const query = params.toString();
  return query ? `/group-buys?${query}` : "/group-buys";
}
