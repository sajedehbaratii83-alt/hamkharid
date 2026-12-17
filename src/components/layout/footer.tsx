import Link from "next/link";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { Logo } from "./logo";

const links = [
  { href: routes.help, label: fa.footer.help },
  { href: routes.rules, label: fa.footer.rules },
  { href: routes.refundPolicy, label: fa.footer.refundPolicy },
  { href: routes.support, label: fa.footer.support },
  { href: routes.sellerRegister, label: fa.footer.sellerRegister },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="space-y-2">
          <Logo />
          <p className="text-sm text-muted">{fa.brand.tagline}</p>
        </div>
        <nav aria-label={fa.footer.links}>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-ink hover:text-brand-700"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
