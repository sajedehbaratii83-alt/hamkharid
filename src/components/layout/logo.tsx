import Link from "next/link";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";

/** Simple shopping-bag mark. Placeholder until final brand assets are provided. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        d="M17 19v-3a7 7 0 0 1 14 0v3"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M9 18h30l-2.2 21.2a3 3 0 0 1-3 2.8H14.2a3 3 0 0 1-3-2.8L9 18Z"
        fill="currentColor"
      />
      <rect x="29" y="28" width="11" height="11" rx="3.5" fill="#F67626" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href={routes.home}
      aria-label={`${fa.brand.name} - ${fa.common.backHome}`}
      className={cn("inline-flex items-center gap-2 text-brand-700", className)}
    >
      <LogoMark className="size-9" />
      <span className="text-2xl font-extrabold leading-none">{fa.brand.name}</span>
    </Link>
  );
}
