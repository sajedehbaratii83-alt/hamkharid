"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, House, PenLine, UserRound, Users } from "lucide-react";
import { useSessionState } from "@/components/auth/session-provider";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";

/** Bottom navigation for phones. */
export function MobileTabBar() {
  const pathname = usePathname();
  const signedIn = useSessionState().status === "authenticated";
  const items = [
    { href: routes.home, label: "خانه", icon: House },
    { href: routes.groupBuys, label: "خرید گروهی", icon: Users },
    { href: routes.newRequest, label: "ثبت درخواست", icon: PenLine },
    { href: routes.requests, label: "درخواست‌ها", icon: ClipboardList },
    { href: signedIn ? routes.account : routes.login, label: signedIn ? "حساب من" : "ورود", icon: UserRound },
  ];
  return (
    <nav aria-label="دسترسی سریع" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => {
          const current = pathname === href;
          return (
            <li key={href}>
              <Link href={href} aria-current={current ? "page" : undefined}
                className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px]", current ? "font-bold text-brand-700" : "text-muted")}>
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
