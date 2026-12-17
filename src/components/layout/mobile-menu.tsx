"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { fa } from "@/messages/fa";
import { AuthNav } from "@/components/auth/auth-nav";
import type { NavItem } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

/** Disclosure menu for small screens. Closes on Escape and when the page changes. */
export function MobileMenu({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? fa.nav.closeMenu : fa.nav.openMenu}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-control text-brand-700 hover:bg-brand-50"
      >
        {open ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
      </button>

      {open && (
        <nav
          id="mobile-menu"
          aria-label={fa.nav.mainNav}
          className="absolute inset-x-0 top-full border-b border-line bg-cream px-4 pb-6 pt-2 shadow-soft"
        >
          <ul className="flex flex-col">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-12 items-center rounded-control px-3 text-lg font-medium hover:bg-brand-50"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-3">
            <AuthNav stacked />
            <ThemeToggle withLabel />
          </div>
        </nav>
      )}
    </div>
  );
}
