import Link from "next/link";
import { Camera, MessageCircle, Send } from "lucide-react";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { Logo } from "./logo";

// آدرس صفحه‌های خودتان را بین "" بنویسید؛ تا وقتی خالی باشد آیکون لینک نمی‌شود.
const socials = [
  { label: "تلگرام", icon: Send, url: "" },
  { label: "اینستاگرام", icon: Camera, url: "" },
  { label: "بله", icon: MessageCircle, url: "" },
];

const columns = [
  {
    title: "دسترسی سریع",
    links: [
      { href: routes.home, label: fa.nav.home },
      { href: routes.groupBuys, label: fa.nav.groupBuys },
      { href: routes.requests, label: fa.nav.requests },
      { href: routes.newRequest, label: fa.nav.newRequest },
    ],
  },
  {
    title: "راهنما و پشتیبانی",
    links: [
      { href: routes.help, label: fa.footer.help },
      { href: routes.rules, label: fa.footer.rules },
      { href: routes.refundPolicy, label: fa.footer.refundPolicy },
      { href: routes.support, label: fa.footer.support },
    ],
  },
  {
    title: "فروشندگان",
    links: [{ href: routes.sellerRegister, label: fa.footer.sellerRegister }],
  },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t-4 border-brand-700 bg-surface">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[2fr_1fr_1fr_1fr] lg:px-8">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm leading-7 text-muted">{fa.brand.tagline}</p>
          <ul className="flex gap-3">
            {socials.map(({ label, icon: Icon, url }) => {
              const box = "flex size-11 items-center justify-center rounded-full border border-line text-brand-700";
              return (
                <li key={label}>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className={`${box} hover:bg-brand-50`}>
                      <Icon className="size-5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span role="img" aria-label={label} title={label} className={box}>
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <nav aria-label={fa.footer.links} className="contents">
          {columns.map((column) => (
            <div key={column.title}>
              <h2 className="mb-2 text-base font-bold text-ink">{column.title}</h2>
              <ul>
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="inline-flex min-h-10 items-center text-sm text-muted hover:text-brand-700">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <p className="border-t border-line px-4 py-4 text-center text-xs text-muted">© ۱۴۰۵ هم خرید</p>
    </footer>
  );
}
