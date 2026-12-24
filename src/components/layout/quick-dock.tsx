"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ClipboardList,
  Info,
  LifeBuoy,
  LogIn,
  Menu,
  Package,
  PenLine,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Store,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { logoutAction } from "@/auth/actions";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";
import { toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { useSessionState } from "@/components/auth/session-provider";
import { ThemeToggle } from "./theme-toggle";

interface DockItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  badge?: number;
}
interface DockGroup {
  title: string;
  items: DockItem[];
}

const t = fa.dock;
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Menu button for the TOP of the page (start side = right in RTL, next to the logo) + the side menu (drawer).
 * The drawer is rendered in <body> through a portal: the sticky header uses backdrop-filter, which would otherwise
 * trap a fixed-position child inside the 64px header.
 *
 * Side menu (drawer) with every section of the site. Opens from the start side (right in RTL) over a dimmed page:
 * title + close button on top, grouped rows, and a bottom bar with login/register (or account/logout) and the
 * day/night switch. It is only navigation: every page still checks permissions on the server.
 */
export function QuickDock() {
  const session = useSessionState();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const drawerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // close after navigating
  useEffect(() => setOpen(false), [pathname]);

  // while open: Escape closes, Tab stays inside the drawer, the page behind does not scroll
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, close]);

  const authed = session.status === "authenticated";
  const groups: DockGroup[] = [
    {
      title: t.groups.shop,
      items: [
        { href: routes.home, label: t.items.home, icon: ShoppingCart },
        { href: routes.groupBuys, label: t.items.groupBuys, icon: Users },
        { href: routes.requests, label: t.items.requests, icon: ClipboardList },
        { href: routes.newRequest, label: t.items.newRequest, icon: PenLine },
      ],
    },
  ];
  if (authed) {
    groups.push({
      title: t.groups.account,
      items: [
        { href: routes.account, label: t.items.account, icon: UserRound },
        { href: routes.notifications, label: t.items.notifications, icon: Bell, badge: session.unread },
        { href: routes.myOrders, label: t.items.myOrders, icon: Package },
        { href: routes.myRequests, label: t.items.myRequests, icon: ClipboardList },
      ],
    });
    groups.push({
      title: t.groups.sell,
      items: session.seller
        ? [
            { href: routes.sellerDashboard, label: t.items.sellerPanel, icon: Store },
            { href: routes.sellerNewListing, label: t.items.newListing, icon: Plus },
            { href: routes.mySales, label: t.items.sales, icon: Receipt },
          ]
        : [{ href: routes.sellerRegister, label: t.items.sellerRegister, icon: Store }],
    });
    if (session.staff) {
      groups.push({ title: t.groups.staff, items: [{ href: routes.admin, label: t.items.admin, icon: ShieldCheck }] });
    }
  } else {
    groups.push({
      title: t.groups.sell,
      items: [{ href: routes.sellerRegister, label: t.items.sellerRegister, icon: Store }],
    });
  }
  groups.push({
    title: t.groups.help,
    items: [
      { href: routes.help, label: t.items.help, icon: Info },
      { href: routes.support, label: t.items.support, icon: LifeBuoy },
    ],
  });

  const unread = authed ? session.unread : 0;

  const drawer = (
    <>
      {/* Dimmed page behind the drawer: click closes. */}
      <div
        aria-hidden="true"
        onClick={close}
        className={cn(
          "fixed inset-0 z-50 bg-black/50 transition-opacity duration-200 motion-reduce:transition-none",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        ref={drawerRef}
        id="side-menu"
        role="dialog"
        aria-modal="true"
        aria-label={t.menu}
        aria-hidden={!open}
        className={cn(
          "fixed inset-y-0 start-0 z-50 flex w-[min(86vw,22rem)] flex-col bg-surface shadow-soft transition-[transform,visibility] duration-200 motion-reduce:transition-none",
          open ? "visible translate-x-0" : "invisible translate-x-full",
        )}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-extrabold text-brand-900">{t.menu}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label={t.close}
            className="inline-flex size-11 items-center justify-center rounded-control text-muted hover:bg-brand-50"
          >
            <X className="size-6" aria-hidden="true" />
          </button>
        </header>

        <nav aria-label={fa.nav.mainNav} className="flex-1 overflow-y-auto">
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="bg-brand-50/70 px-5 py-2 text-sm font-bold text-muted">{group.title}</h3>
              <ul>
                {group.items.map((item) => {
                  const current = pathname === item.href;
                  return (
                    <li key={item.href} className="border-b border-line">
                      <Link
                        href={item.href}
                        aria-current={current ? "page" : undefined}
                        className={cn(
                          "flex min-h-14 items-center gap-3 px-5 py-3 font-medium transition-colors hover:bg-brand-50",
                          current ? "bg-brand-100 text-brand-700" : "text-ink",
                        )}
                      >
                        <item.icon className="size-5 shrink-0 text-brand-600" aria-hidden="true" />
                        <span className="flex-1">{item.label}</span>
                        {item.badge ? (
                          <span className="min-w-6 rounded-full bg-accent-600 px-1.5 text-center text-xs font-bold leading-6 text-white">
                            {item.badge > 99 ? "+" + toPersianDigits(99) : toPersianDigits(item.badge)}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>

        {/* Bottom bar: account actions + day/night. */}
        <footer className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3">
          {authed ? (
            <>
              <Link href={routes.account} className="flex min-w-0 items-center gap-2 font-bold text-ink">
                <UserRound className="size-5 shrink-0 text-brand-600" aria-hidden="true" />
                <span className="truncate">{session.displayName || t.items.account}</span>
              </Link>
              <form action={logoutAction}>
                <button type="submit" className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium text-muted hover:bg-brand-50">
                  {fa.account.logout}
                </button>
              </form>
            </>
          ) : (
            <Link href={routes.login} className="inline-flex min-h-11 items-center gap-2 font-bold text-brand-700">
              <LogIn className="size-5" aria-hidden="true" />
              {t.loginRegister}
            </Link>
          )}
          <ThemeToggle />
        </footer>
      </aside>
    </>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="side-menu"
        aria-label={unread > 0 ? `${t.open} (${toPersianDigits(unread)} ${fa.notifications.bellUnread})` : t.open}
        className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-ink transition-colors hover:bg-brand-50 motion-reduce:transition-none"
      >
        <Menu className="size-6" aria-hidden="true" />
        {unread > 0 && <span aria-hidden="true" className="absolute -end-1 -top-1 size-3.5 rounded-full bg-accent-600 ring-2 ring-cream" />}
      </button>
      {mounted ? createPortal(drawer, document.body) : null}
    </>
  );
}
