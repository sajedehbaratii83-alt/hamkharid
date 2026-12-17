import { Search } from "lucide-react";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import type { Category } from "@/marketplace/types";

/** Works without JavaScript: a plain GET form to the listing page. */
export function SearchBar({ categories, defaultQuery = "", defaultCategory = null }: {
  categories: Category[];
  defaultQuery?: string;
  defaultCategory?: string | null;
}) {
  return (
    <form action={routes.groupBuys} method="get" role="search" className="flex flex-col gap-2 rounded-card border border-line bg-surface p-2 shadow-soft sm:flex-row">
      <div className="relative flex-1">
        <label htmlFor="search-q" className="sr-only">
          {fa.market.listing.searchLabel}
        </label>
        <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id="search-q"
          name="q"
          type="search"
          maxLength={80}
          defaultValue={defaultQuery}
          placeholder={fa.market.listing.searchPlaceholder}
          className="h-12 w-full rounded-control bg-transparent ps-12 pe-4 text-ink placeholder:text-muted/70"
        />
      </div>
      <div>
        <label htmlFor="search-category" className="sr-only">
          {fa.market.listing.categoryLabel}
        </label>
        <select
          id="search-category"
          name="category"
          defaultValue={defaultCategory ?? ""}
          className="h-12 w-full rounded-control border border-line bg-surface px-3 text-ink sm:w-48"
        >
          <option value="">{fa.market.listing.allCategories}</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className="inline-flex h-12 items-center justify-center rounded-control bg-accent-600 px-8 font-bold text-white hover:bg-accent-700"
      >
        {fa.market.listing.searchLabel}
      </button>
    </form>
  );
}
