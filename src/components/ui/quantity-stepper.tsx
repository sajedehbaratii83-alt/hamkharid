"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";
import { normalizeDigits, toPersianDigits } from "@/lib/persian";

interface QuantityStepperProps {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
  className?: string;
}

const stepButton =
  "flex size-11 items-center justify-center rounded-full text-brand-700 hover:bg-brand-50 disabled:pointer-events-none disabled:opacity-40";

/** Quantity input with − / + buttons. Accepts Persian, Arabic and Latin digits. */
export function QuantityStepper({
  value,
  defaultValue,
  onChange,
  min = 1,
  max = 999,
  label = fa.common.quantity,
  className,
}: QuantityStepperProps) {
  const [inner, setInner] = useState(defaultValue ?? min);
  const [draft, setDraft] = useState<string | null>(null);
  const current = value ?? inner;

  function commit(next: number) {
    const clamped = Math.min(max, Math.max(min, next));
    setInner(clamped);
    onChange?.(clamped);
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1",
        className,
      )}
    >
      <button
        type="button"
        aria-label={fa.common.decrease}
        className={stepButton}
        disabled={current <= min}
        onClick={() => commit(current - 1)}
      >
        <Minus className="size-5" aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        className="h-11 w-16 bg-transparent text-center text-lg font-bold text-ink"
        value={draft ?? toPersianDigits(current)}
        onChange={(e) => {
          const digits = normalizeDigits(e.target.value).replace(/\D/g, "");
          if (digits === "") {
            setDraft("");
            return;
          }
          setDraft(null);
          commit(Number(digits));
        }}
        onBlur={() => setDraft(null)}
      />
      <button
        type="button"
        aria-label={fa.common.increase}
        className={stepButton}
        disabled={current >= max}
        onClick={() => commit(current + 1)}
      >
        <Plus className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
