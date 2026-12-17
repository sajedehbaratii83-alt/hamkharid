import { describe, expect, it } from "vitest";
import { MAX_PAGE } from "../marketplace/params";
import { parseOfferSort, parseRequestListingParams, requestListingHref } from "./params";

describe("parseRequestListingParams", () => {
  it("has safe defaults", () => {
    expect(parseRequestListingParams({})).toEqual({ q: "", categorySlug: null, city: null, sort: "newest", page: 1 });
  });

  it("accepts valid values", () => {
    expect(parseRequestListingParams({ q: " کتری ", category: "home-kitchen", city: "مشهد", sort: "most_demand", page: "۲" })).toEqual({
      q: "کتری",
      categorySlug: "home-kitchen",
      city: "مشهد",
      sort: "most_demand",
      page: 2,
    });
  });

  it("rejects unknown cities, sorts and bad slugs; clamps pages", () => {
    const p = parseRequestListingParams({ city: "Gotham", sort: "x; DROP", category: "../x", page: "999999" });
    expect(p.city).toBeNull();
    expect(p.sort).toBe("newest");
    expect(p.categorySlug).toBeNull();
    expect(p.page).toBe(MAX_PAGE);
    expect(parseRequestListingParams({ page: "-3" }).page).toBe(1);
  });

  it("builds clean links", () => {
    const base = parseRequestListingParams({});
    expect(requestListingHref(base)).toBe("/requests");
    const url = new URL(requestListingHref(base, { city: "مشهد", page: 3, sort: "ending_soon" }), "http://x");
    expect(url.searchParams.get("city")).toBe("مشهد");
    expect(url.searchParams.get("page")).toBe("3");
    expect(url.searchParams.get("sort")).toBe("ending_soon");
  });
});

describe("parseOfferSort", () => {
  it("whitelists", () => {
    expect(parseOfferSort("price_asc")).toBe("price_asc");
    expect(parseOfferSort("evil")).toBe("total_asc");
    expect(parseOfferSort(undefined)).toBe("total_asc");
    expect(parseOfferSort(["delivery_asc", "x"])).toBe("delivery_asc");
  });
});
