import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { AuthNav } from "@/components/auth/auth-nav";
import { Logo } from "./logo";
import { NavLinks, type NavItem } from "./nav-links";
import { QuickDock } from "./quick-dock";
import { ThemeToggle } from "./theme-toggle";

const navItems: NavItem[] = [
  { href: routes.home, label: fa.nav.home },
  { href: routes.groupBuys, label: fa.nav.groupBuys },
  { href: routes.requests, label: fa.nav.requests },
  { href: routes.newRequest, label: fa.nav.newRequest },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
        <div className="relative mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <QuickDock />
            <Logo />
          </div>

          <ThemeToggle className="lg:hidden" />

          <nav aria-label={fa.nav.mainNav} className="hidden lg:block">
            <NavLinks items={navItems} />
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <ThemeToggle />
            <AuthNav />
          </div>

        </div>
    </header>
  );
}
