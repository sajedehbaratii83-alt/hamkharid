import Link from "next/link";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { SORT_OPTIONS, type ListingParams } from "@/marketplace/params";
import type { Category } from "@/marketplace/types";

/** Filter form (GET, no JavaScript needed). Submitting resets to page 1. */
export function ListingFilters({ params, categories }: { params: ListingParams; categories: Category[] }) {
  const control = "h-12 w-full rounded-control border border-line bg-surface px-3 text-ink";
  const hasFilters = params.q !== "" || params.categorySlug !== null || params.freeShipping || params.sort !== "ending_soon";

  return (
    <form action={routes.groupBuys} method="get" role="search" className="grid gap-4 rounded-card border border-line bg-surface p-4 shadow-soft md:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto_auto] lg:items-end">
      <div className="space-y-1.5">
        <label htmlFor="f-q" className="block text-sm font-bold">
          {fa.market.listing.searchLabel}
        </label>
        <input id="f-q" name="q" type="search" maxLength={80} defaultValue={params.q} placeholder={fa.market.listing.searchPlaceholder} className={control} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="f-category" className="block text-sm font-bold">
          {fa.market.listing.categoryLabel}
        </label>
        <select id="f-category" name="category" defaultValue={params.categorySlug ?? ""} className={control}>
          <option value="">{fa.market.listing.allCategories}</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="f-sort" className="block text-sm font-bold">
          {fa.market.listing.sortLabel}
        </label>
        <select id="f-sort" name="sort" defaultValue={params.sort} className={control}>
          {SORT_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {fa.market.listing.sort[option]}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-12 items-center gap-2 font-medium">
        <input type="checkbox" name="free" value="1" defaultChecked={params.freeShipping} className="size-5 accent-brand-700" />
        {fa.market.listing.freeShipping}
      </label>
      <div className="flex items-center gap-2">
        <button type="submit" className="inline-flex h-12 items-center justify-center rounded-control bg-brand-700 px-6 font-bold text-white hover:bg-brand-900">
          {fa.market.listing.apply}
        </button>
        {hasFilters && (
          <Link href={routes.groupBuys} className="inline-flex min-h-12 items-center px-2 font-medium text-brand-700 underline underline-offset-4">
            {fa.market.listing.clearFilters}
          </Link>
        )}
      </div>
    </form>
  );
}
