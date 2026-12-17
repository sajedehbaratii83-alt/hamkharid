import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { AuthNav } from "@/components/auth/auth-nav";
import { SessionProvider } from "@/components/auth/session-provider";
import { Logo } from "./logo";
import { NavLinks, type NavItem } from "./nav-links";
import { MobileMenu } from "./mobile-menu";

const navItems: NavItem[] = [
  { href: routes.groupBuys, label: fa.nav.groupBuys },
  { href: routes.requests, label: fa.nav.requests },
  { href: routes.newRequest, label: fa.nav.newRequest },
  { href: routes.help, label: fa.nav.help },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
      <SessionProvider>
        <div className="relative mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Logo />

          <nav aria-label={fa.nav.mainNav} className="hidden lg:block">
            <NavLinks items={navItems} />
          </nav>

          <div className="hidden lg:block">
            <AuthNav />
          </div>

          <MobileMenu items={navItems} />
        </div>
      </SessionProvider>
    </header>
  );
}
