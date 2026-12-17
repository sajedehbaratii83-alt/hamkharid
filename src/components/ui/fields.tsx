"use client";

import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";
import { toPersianDigits } from "@/lib/persian";

const controlStyles =
  "w-full rounded-control border border-line bg-surface px-4 text-ink placeholder:text-muted/70 focus-visible:border-brand-700 disabled:bg-black/5 disabled:opacity-70";

interface FieldMeta {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
}

function useFieldIds(id: string | undefined, meta: FieldMeta) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy =
    [meta.hint && !meta.error ? hintId : null, meta.error ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return { fieldId, hintId, errorId, describedBy };
}

function FieldShell({
  fieldId,
  hintId,
  errorId,
  meta,
  children,
}: {
  fieldId: string;
  hintId: string;
  errorId: string;
  meta: FieldMeta;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-sm font-bold text-ink">
        {meta.label}
        {meta.required && (
          <span className="ms-1 text-danger-700" aria-hidden="true">
            *
          </span>
        )}
        {meta.optional && (
          <span className="ms-1 font-normal text-muted">{fa.common.optional}</span>
        )}
      </label>
      {children}
      {meta.hint && !meta.error && (
        <p id={hintId} className="text-sm text-muted">
          {meta.hint}
        </p>
      )}
      {meta.error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-danger-700">
          {meta.error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  required,
  optional,
  id,
  className,
  ...props
}: FieldMeta & InputHTMLAttributes<HTMLInputElement>) {
  const meta = { label, hint, error, required, optional };
  const { fieldId, hintId, errorId, describedBy } = useFieldIds(id, meta);
  return (
    <FieldShell fieldId={fieldId} hintId={hintId} errorId={errorId} meta={meta}>
      <input
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(controlStyles, "h-12", error && "border-danger-700", className)}
        {...props}
      />
    </FieldShell>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export function SelectField({
  label,
  hint,
  error,
  required,
  optional,
  id,
  className,
  options,
  placeholder,
  ...props
}: FieldMeta &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: SelectOption[];
    placeholder?: string;
  }) {
  const meta = { label, hint, error, required, optional };
  const { fieldId, hintId, errorId, describedBy } = useFieldIds(id, meta);
  return (
    <FieldShell fieldId={fieldId} hintId={hintId} errorId={errorId} meta={meta}>
      <div className="relative">
        <select
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            controlStyles,
            "h-12 appearance-none pe-10",
            error && "border-danger-700",
            className,
          )}
          {...props}
        >
          {placeholder && (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute end-3 top-1/2 size-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>
    </FieldShell>
  );
}

export function TextareaField({
  label,
  hint,
  error,
  required,
  optional,
  id,
  className,
  maxLength,
  onChange,
  defaultValue,
  ...props
}: FieldMeta &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "maxLength"> & { maxLength: number }) {
  const meta = { label, hint, error, required, optional };
  const { fieldId, hintId, errorId, describedBy } = useFieldIds(id, meta);
  const [length, setLength] = useState(String(defaultValue ?? "").length);
  return (
    <FieldShell fieldId={fieldId} hintId={hintId} errorId={errorId} meta={meta}>
      <textarea
        id={fieldId}
        required={required}
        maxLength={maxLength}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => {
          setLength(e.target.value.length);
          onChange?.(e);
        }}
        className={cn(controlStyles, "min-h-28 py-3", error && "border-danger-700", className)}
        {...props}
      />
      <p className="text-end text-sm text-muted" aria-hidden="true">
        {toPersianDigits(length)}/{toPersianDigits(maxLength)}
      </p>
    </FieldShell>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
  disabled,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} className="size-5 accent-brand-700" />
      <span>{label}</span>
    </label>
  );
}
