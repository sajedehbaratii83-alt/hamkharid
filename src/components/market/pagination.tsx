import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";

/** Page numbers to show: first, last, and a window around the current page ("…" for gaps). */
export function pageWindow(current: number, total: number): (number | "gap")[] {
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result: (number | "gap")[] = [];
  sorted.forEach((page, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined && page - previous > 1) result.push("gap");
    result.push(page);
  });
  return result;
}

const itemStyle = "flex size-11 items-center justify-center rounded-full border border-line bg-surface font-bold";

interface PaginationProps {
  current: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}

export function Pagination({ current, totalPages, hrefFor }: PaginationProps) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={fa.market.listing.pagination} className="mt-8">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        <li>
          {current > 1 ? (
            <Link href={hrefFor(current - 1)} aria-label={fa.market.listing.prev} className={itemStyle}>
              <ChevronRight className="size-5" aria-hidden="true" />
            </Link>
          ) : null}
        </li>
        {pageWindow(current, totalPages).map((page, index) =>
          page === "gap" ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-muted">
              …
            </li>
          ) : (
            <li key={page}>
              <Link
                href={hrefFor(page)}
                aria-label={`${fa.market.listing.page} ${toPersianDigits(page)}`}
                aria-current={page === current ? "page" : undefined}
                className={cn(itemStyle, page === current ? "border-brand-700 bg-brand-700 text-white" : "text-brand-700 hover:bg-brand-50")}
              >
                {toPersianDigits(page)}
              </Link>
            </li>
          ),
        )}
        <li>
          {current < totalPages ? (
            <Link href={hrefFor(current + 1)} aria-label={fa.market.listing.next} className={itemStyle}>
              <ChevronLeft className="size-5" aria-hidden="true" />
            </Link>
          ) : null}
        </li>
      </ul>
    </nav>
  );
}
