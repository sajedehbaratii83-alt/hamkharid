import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { fa } from "@/messages/fa";

export interface Crumb {
  label: string;
  href?: string;
}

/** The last crumb is the current page (no link). */
export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label={fa.market.breadcrumb} className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1">
              {item.href && !last ? (
                <Link href={item.href} className="hover:text-brand-700 hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "font-bold text-ink" : undefined}>
                  {item.label}
                </span>
              )}
              {!last && <ChevronLeft className="size-4" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
