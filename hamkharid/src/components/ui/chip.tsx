import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type ChipTone = "neutral" | "success" | "warning" | "info" | "danger";

const tones: Record<ChipTone, string> = {
  neutral: "bg-black/5 text-ink",
  success: "bg-brand-100 text-brand-700",
  warning: "bg-accent-50 text-accent-700",
  info: "bg-info-100 text-info-700",
  danger: "bg-danger-50 text-danger-700",
};

interface ChipProps {
  tone?: ChipTone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}

/** Small status label (e.g. "۱۲ ساعت باقی‌مانده", "تکمیل شد"). Meaning is always in the text, not only the color. */
export function Chip({ tone = "neutral", icon: Icon, className, children }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium",
        tones[tone],
        className,
      )}
    >
      {Icon && <Icon className="size-4" aria-hidden="true" />}
      {children}
    </span>
  );
}
