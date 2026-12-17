import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Tone = "plain" | "brand" | "accent";

const tones: Record<Tone, string> = {
  plain: "bg-surface",
  brand: "bg-brand-100/60",
  accent: "bg-accent-50",
};

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: Tone;
}

export function Card({ tone = "plain", className, ...props }: CardProps) {
  return (
    <div
      className={cn("rounded-card border border-line p-5 shadow-soft", tones[tone], className)}
      {...props}
    />
  );
}
