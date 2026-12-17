import Link from "next/link";
import { CITIES } from "@/domain/cities";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { REQUEST_SORTS, type RequestListingParams } from "@/requests/params";
import type { Category } from "@/marketplace/types";

export function RequestFilters({ params, categories }: { params: RequestListingParams; categories: Category[] }) {
  const control = "h-12 w-full rounded-control border border-line bg-surface px-3 text-ink";
  const hasFilters = params.q !== "" || params.categorySlug !== null || params.city !== null || params.sort !== "newest";
  const t = fa.requests.listing;

  return (
    <form action={routes.requests} method="get" role="search" className="grid gap-4 rounded-card border border-line bg-surface p-4 shadow-soft md:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
      <div className="space-y-1.5">
        <label htmlFor="r-q" className="block text-sm font-bold">
          {t.searchLabel}
        </label>
        <input id="r-q" name="q" type="search" maxLength={80} defaultValue={params.q} placeholder={t.searchPlaceholder} className={control} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="r-category" className="block text-sm font-bold">
          {t.categoryLabel}
        </label>
        <select id="r-category" name="category" defaultValue={params.categorySlug ?? ""} className={control}>
          <option value="">{t.allCategories}</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="r-city" className="block text-sm font-bold">
          {t.cityLabel}
        </label>
        <select id="r-city" name="city" defaultValue={params.city ?? ""} className={control}>
          <option value="">{t.allCities}</option>
          {CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="r-sort" className="block text-sm font-bold">
          {t.sortLabel}
        </label>
        <select id="r-sort" name="sort" defaultValue={params.sort} className={control}>
          {REQUEST_SORTS.map((s) => (
            <option key={s} value={s}>
              {t.sort[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <button type="submit" className="inline-flex h-12 items-center justify-center rounded-control bg-brand-700 px-6 font-bold text-white hover:bg-brand-900">
          {t.apply}
        </button>
        {hasFilters && (
          <Link href={routes.requests} className="inline-flex min-h-12 items-center px-2 font-medium text-brand-700 underline underline-offset-4">
            {t.clear}
          </Link>
        )}
      </div>
    </form>
  );
}
