import Link from "next/link";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import type { Category } from "@/marketplace/types";

export function CategoryPills({ categories, active }: { categories: Category[]; active: string | null }) {
  const pill = "inline-flex min-h-11 items-center rounded-full border px-5 font-medium transition-colors";
  return (
    <nav aria-label={fa.market.listing.categories}>
      <ul className="flex gap-2 overflow-x-auto pb-2 [&>li]:shrink-0 lg:flex-wrap lg:overflow-visible lg:pb-0">
        <li>
          <Link
            href={routes.groupBuys}
            aria-current={active === null ? "page" : undefined}
            className={cn(pill, active === null ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-ink hover:bg-brand-50")}
          >
            {fa.market.listing.allCategories}
          </Link>
        </li>
        {categories.map((c) => (
          <li key={c.slug}>
            <Link
              href={`${routes.groupBuys}?category=${encodeURIComponent(c.slug)}`}
              aria-current={active === c.slug ? "page" : undefined}
              className={cn(pill, active === c.slug ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-ink hover:bg-brand-50")}
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
