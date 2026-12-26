import Link from "next/link";
import { Camera, MessageCircle, Send } from "lucide-react";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { LogoMark } from "./logo";

// آدرس صفحه‌های خودتان را بین "" بنویسید؛ تا وقتی خالی باشد آیکون لینک نمی‌شود.
const socials = [
  { label: "تلگرام", icon: Send, url: "" },
  { label: "اینستاگرام", icon: Camera, url: "" },
  { label: "بله", icon: MessageCircle, url: "" },
];

const links = [
  { href: routes.help, label: fa.nav.help },
  { href: routes.support, label: fa.footer.support },
  { href: routes.rules, label: fa.footer.rules },
  { href: routes.refundPolicy, label: fa.footer.refundPolicy },
];

export function Footer() {
  return (
    <footer className="mt-16 bg-brand-700 text-white">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-6 text-center lg:flex-row lg:justify-between lg:text-start">
          <div className="space-y-2">
            <Link href={routes.home} className="inline-flex items-center gap-2">
              <LogoMark className="size-9" />
              <span className="text-2xl font-extrabold">{fa.brand.name}</span>
            </Link>
            <p className="text-sm text-white/80">پلتفرم خرید گروهی</p>
          </div>
          <nav aria-label={fa.footer.links}>
            <ul className="flex flex-wrap justify-center gap-x-8 gap-y-1">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="inline-flex min-h-11 items-center text-sm font-bold hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <ul className="flex gap-2">
            {socials.map(({ label, icon: Icon, url }) => {
              const box = "flex size-11 items-center justify-center rounded-full";
              const icon = <Icon className="size-5" aria-hidden="true" />;
              return (
                <li key={label}>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className={`${box} hover:bg-white/10`}>
                      {icon}
                    </a>
                  ) : (
                    <span role="img" aria-label={label} title={label} className={box}>
                      {icon}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="mt-8 border-t border-white/25 pt-5 text-center text-sm text-white/80">© ۱۴۰۵ - تمامی حقوق محفوظ است.</p>
      </div>
    </footer>
  );
}

