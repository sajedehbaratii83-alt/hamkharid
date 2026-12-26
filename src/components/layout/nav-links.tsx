"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ClipboardList, House, PenLine, Users } from "lucide-react";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";

export interface NavItem {
  href: string;
  label: string;
}

const icons: Record<string, typeof House> = {
  [routes.home]: House,
  [routes.groupBuys]: Users,
  [routes.requests]: ClipboardList,
  [routes.newRequest]: PenLine,
  [routes.help]: BookOpen,
};

/** Desktop navigation links. Marks the current page with aria-current. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {items.map((item) => {
        const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = icons[item.href];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-control px-2 text-sm xl:px-3 xl:text-base font-medium transition-colors hover:bg-brand-50",
                current ? "text-brand-700 font-bold" : "text-ink",
              )}
            >
              {Icon && <Icon className="hidden size-4 xl:block" aria-hidden="true" />}
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
