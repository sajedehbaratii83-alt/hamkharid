import { cn } from "@/lib/cn";

/** Placeholder block shown while content loads. Decorative: hidden from screen readers. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-control bg-black/10", className)}
    />
  );
}
