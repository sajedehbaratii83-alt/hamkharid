import { cn } from "@/lib/cn";

interface ProgressBarProps {
  value: number;
  max: number;
  /** Accessible name, e.g. "پیشرفت تکمیل خرید گروهی" */
  label: string;
  className?: string;
}

/** Progress toward a target. Fills from the start edge (right in RTL). */
export function ProgressBar({ value, max, label, className }: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(safeMax, Math.max(0, value));
  const pct = Math.round((clamped / safeMax) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      className={cn("h-2.5 w-full overflow-hidden rounded-full bg-black/10", className)}
    >
      <div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
    </div>
  );
}
