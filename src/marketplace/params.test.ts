import { describe, expect, it } from "vitest";
import {
  DEFAULT_SORT,
  escapeLike,
  listingHref,
  parseListingParams,
  searchPatterns,
  buildSearchText,
  MAX_PAGE,
  MAX_QUERY_LENGTH,
} from "./params";

describe("parseListingParams", () => {
  it("uses safe defaults", () => {
    expect(parseListingParams({})).toEqual({ q: "", categorySlug: null, sort: DEFAULT_SORT, freeShipping: false, page: 1 });
  });

  it("accepts valid values", () => {
    const p = parseListingParams({ q: " کتری  برقی ", category: "home-kitchen", sort: "price_asc", free: "1", page: "3" });
    expect(p).toEqual({ q: "کتری برقی", categorySlug: "home-kitchen", sort: "price_asc", freeShipping: true, page: 3 });
  });

  it("whitelists sort and validates category slug", () => {
    expect(parseListingParams({ sort: "price; DROP TABLE" }).sort).toBe(DEFAULT_SORT);
    expect(parseListingParams({ category: "Bad Slug!" }).categorySlug).toBeNull();
    expect(parseListingParams({ category: "x".repeat(80) }).categorySlug).toBeNull();
    expect(parseListingParams({ category: "../../etc" }).categorySlug).toBeNull();
  });

  it("clamps the page and understands Persian digits", () => {
    expect(parseListingParams({ page: "0" }).page).toBe(1);
    expect(parseListingParams({ page: "-4" }).page).toBe(1);
    expect(parseListingParams({ page: "abc" }).page).toBe(1);
    expect(parseListingParams({ page: "999999" }).page).toBe(MAX_PAGE);
    expect(parseListingParams({ page: "۵" }).page).toBe(5);
    expect(parseListingParams({ page: "1".repeat(30) }).page).toBe(1);
  });

  it("limits and cleans the query", () => {
    expect(parseListingParams({ q: "a".repeat(500) }).q).toHaveLength(MAX_QUERY_LENGTH);
    expect(parseListingParams({ q: "a\u0000b\nc" }).q).toBe("a b c");
  });

  it("takes the first value of repeated parameters", () => {
    expect(parseListingParams({ q: ["اول", "دوم"] }).q).toBe("اول");
  });

  it("only free=1 enables free shipping", () => {
    expect(parseListingParams({ free: "true" }).freeShipping).toBe(false);
    expect(parseListingParams({ free: "1" }).freeShipping).toBe(true);
  });
});

describe("search", () => {
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("builds AND patterns, capped at 4 unique tokens", () => {
    expect(searchPatterns("کتری برقی")).toEqual(["%کتری%", "%برقی%"]);
    expect(searchPatterns("a a a")).toEqual(["%a%"]);
    expect(searchPatterns("a b c d e f")).toHaveLength(4);
    expect(searchPatterns("   ")).toEqual([]);
  });

  it("treats wildcards in user input literally", () => {
    expect(searchPatterns("100%")).toEqual(["%100\\%%"]);
  });

  it("unifies Arabic/Persian variants and digits between query and stored text", () => {
    const stored = buildSearchText(["كتري برقي استيل", "K-220", null, "۲۲۰"]);
    const [pattern] = searchPatterns("کتری");
    expect(stored.includes((pattern as string).slice(1, -1))).toBe(true);
    expect(stored).toContain("220");
    expect(searchPatterns("۲۲۰")).toEqual(["%220%"]);
  });

  it("ignores ZWNJ differences", () => {
    const stored = buildSearchText(["هدفون بی‌سیم"]);
    for (const p of searchPatterns("بی سیم")) expect(stored.includes(p.slice(1, -1))).toBe(true);
    for (const p of searchPatterns("بی‌سیم")) expect(stored.includes(p.slice(1, -1))).toBe(true);
  });
});

describe("listingHref", () => {
  const base = parseListingParams({});

  it("omits defaults", () => {
    expect(listingHref(base)).toBe("/group-buys");
  });

  it("encodes values and resets the page when asked", () => {
    const current = parseListingParams({ q: "کتری", category: "home-kitchen", page: "4" });
    const href = listingHref(current, { page: 1, sort: "newest", freeShipping: true });
    const url = new URL(href, "http://x");
    expect(url.pathname).toBe("/group-buys");
    expect(url.searchParams.get("q")).toBe("کتری");
    expect(url.searchParams.get("category")).toBe("home-kitchen");
    expect(url.searchParams.get("sort")).toBe("newest");
    expect(url.searchParams.get("free")).toBe("1");
    expect(url.searchParams.has("page")).toBe(false);
  });
});
