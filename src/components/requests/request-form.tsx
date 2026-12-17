"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { LAUNCH_CITY } from "@/lib/launch";
import { CITIES } from "@/domain/cities";
import {
  DELIVERY_METHODS,
  DEFAULT_REQUEST_EXPIRY_DAYS,
  NEEDED_WITHIN_DAYS,
  REQUEST_EXPIRY_DAYS,
  UNITS,
  URGENCY_LEVELS,
  type LockableField,
} from "@/domain/request";
import type { FieldErrorCode } from "@/domain/request.schema";
import { formatNumber, formatToman, parseWholeNumber, toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { createRequestAction, updateRequestAction } from "@/requests/actions";
import { initialActionState } from "@/requests/types-actions";
import type { Category } from "@/marketplace/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckboxField, SelectField, TextareaField, TextField } from "@/components/ui/fields";

const f = fa.requests.form;

type Values = Record<string, string>;

interface RequestFormProps {
  mode: "create" | "edit";
  categories: Category[];
  requestId?: string;
  /** Stored values (edit mode). */
  defaults?: Values;
  locked?: readonly LockableField[];
  cancelHref: string;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="space-y-4" aria-label={title}>
      <h2 className="text-lg font-extrabold text-brand-900">{title}</h2>
      {children}
    </Card>
  );
}

/** Create / edit form with a live preview. Server re-validates everything. */
export function RequestForm({ mode, categories, requestId, defaults = {}, locked = [], cancelHref }: RequestFormProps) {
  const [state, action, pending] = useActionState(mode === "create" ? createRequestAction : updateRequestAction, initialActionState);
  const [preview, setPreview] = useState<Values>(defaults);

  // After a server-side error the submitted values come back and win over stored defaults.
  const v = (name: string, fallback = ""): string => state.values?.[name] ?? defaults[name] ?? fallback;
  const err = (name: string): string | undefined => {
    const code: FieldErrorCode | undefined = state.errors?.[name];
    return code ? f.fieldErrors[code] : undefined;
  };
  const isLocked = (field: LockableField) => locked.includes(field);

  const readPreview = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const next: Values = {};
    for (const [key, value] of data.entries()) if (typeof value === "string") next[key] = value;
    setPreview(next);
  };

  const categoryName = categories.find((c) => c.slug === (preview.categorySlug ?? v("categorySlug")))?.name;
  const quantity = parseWholeNumber(preview.quantity ?? v("quantity"));
  const target = parseWholeNumber(preview.targetUnitPrice ?? v("targetUnitPrice"));
  const max = parseWholeNumber(preview.maxUnitPrice ?? v("maxUnitPrice"));
  const unit = (preview.unit ?? v("unit", "piece")) as keyof typeof fa.requests.units;
  const previewTitle = preview.title ?? v("title");

  return (
    <form action={action} onChange={(e) => readPreview(e.currentTarget)} className="space-y-6" noValidate>
      {requestId && <input type="hidden" name="requestId" value={requestId} />}

      {state.error && (
        <p role="alert" className="rounded-control bg-danger-50 p-4 font-medium text-danger-700">
          {state.error}
        </p>
      )}
      {locked.length > 0 && (
        <p role="note" className="rounded-control bg-info-100 p-4 text-info-700">
          {f.lockedNote}
        </p>
      )}

      <Section title={f.sections.product}>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField name="title" label={f.fields.title} placeholder={f.fields.titlePlaceholder} defaultValue={v("title")} error={err("title")} required readOnly={isLocked("title")} maxLength={150} />
          {isLocked("categorySlug") ? (
            <>
              <input type="hidden" name="categorySlug" value={v("categorySlug")} />
              <SelectField label={f.fields.category} value={v("categorySlug")} disabled onChange={() => undefined} options={categories.map((c) => ({ value: c.slug, label: c.name }))} />
            </>
          ) : (
            <SelectField name="categorySlug" label={f.fields.category} placeholder={f.fields.categoryPlaceholder} defaultValue={v("categorySlug")} error={err("categorySlug")} required options={categories.map((c) => ({ value: c.slug, label: c.name }))} />
          )}
          <TextField name="brand" label={f.fields.brand} defaultValue={v("brand")} error={err("brand")} optional maxLength={60} />
          <TextField name="model" label={f.fields.model} defaultValue={v("model")} error={err("model")} optional maxLength={60} dir="ltr" className="text-start" />
          <div className="md:col-span-2">
            <TextField name="referenceUrl" label={f.fields.link} hint={f.fields.linkHint} defaultValue={v("referenceUrl")} error={err("referenceUrl")} optional type="url" inputMode="url" dir="ltr" className="text-start" maxLength={500} />
          </div>
          <div className="md:col-span-2">
            <TextareaField name="description" label={f.fields.description} placeholder={f.fields.descriptionPlaceholder} defaultValue={v("description")} error={err("description")} optional maxLength={500} />
          </div>
        </div>
      </Section>

      <Section title={f.sections.quantity}>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField name="quantity" label={f.fields.quantity} defaultValue={v("quantity", "1")} error={err("quantity")} required inputMode="numeric" dir="ltr" className="text-start" readOnly={isLocked("quantity")} />
          {isLocked("unit") ? (
            <>
              <input type="hidden" name="unit" value={v("unit", "piece")} />
              <SelectField label={f.fields.unit} value={v("unit", "piece")} disabled onChange={() => undefined} options={UNITS.map((u) => ({ value: u, label: fa.requests.units[u] }))} />
            </>
          ) : (
            <SelectField name="unit" label={f.fields.unit} defaultValue={v("unit", "piece")} error={err("unit")} options={UNITS.map((u) => ({ value: u, label: fa.requests.units[u] }))} />
          )}
        </div>
        <CheckboxField name="flexibleQuantity" label={f.fields.flexible} defaultChecked={state.values ? state.values.flexibleQuantity === "on" : defaults.flexibleQuantity === "on"} />
      </Section>

      <Section title={f.sections.budget}>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField name="targetUnitPrice" label={f.fields.target} defaultValue={v("targetUnitPrice")} error={err("targetUnitPrice")} optional inputMode="numeric" dir="ltr" className="text-start" />
          <TextField name="maxUnitPrice" label={f.fields.max} defaultValue={v("maxUnitPrice")} error={err("maxUnitPrice")} optional inputMode="numeric" dir="ltr" className="text-start" />
        </div>
        <CheckboxField name="priceNegotiable" label={f.fields.negotiable} defaultChecked={state.values ? state.values.priceNegotiable === "on" : defaults.priceNegotiable === "on"} />
      </Section>

      <Section title={f.sections.delivery}>
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField name="deliveryCity" label={f.fields.city} placeholder={f.fields.cityPlaceholder} defaultValue={v("deliveryCity", LAUNCH_CITY)} error={err("deliveryCity")} required options={CITIES.map((c) => ({ value: c, label: c }))} />
          <SelectField name="deliveryMethod" label={f.fields.method} defaultValue={v("deliveryMethod", "shipping")} error={err("deliveryMethod")} options={DELIVERY_METHODS.map((m) => ({ value: m, label: fa.requests.deliveryMethods[m] }))} />
          <SelectField name="neededWithinDays" label={f.fields.neededWithin} defaultValue={v("neededWithinDays", "10")} error={err("neededWithinDays")} options={NEEDED_WITHIN_DAYS.map((d) => ({ value: String(d), label: `${f.upTo} ${toPersianDigits(d)} ${f.days}` }))} />
          <SelectField name="urgency" label={f.fields.urgency} defaultValue={v("urgency", "normal")} error={err("urgency")} options={URGENCY_LEVELS.map((u) => ({ value: u, label: fa.requests.urgency[u] }))} />
        </div>
      </Section>

      <Section title={f.sections.notes}>
        <TextareaField name="notes" label={f.fields.notes} placeholder={f.fields.notesPlaceholder} defaultValue={v("notes")} error={err("notes")} optional maxLength={1000} />
      </Section>

      {mode === "create" && (
        <Section title={f.sections.visibility}>
          <SelectField name="expiresInDays" label={f.fields.expires} defaultValue={v("expiresInDays", String(DEFAULT_REQUEST_EXPIRY_DAYS))} error={err("expiresInDays")} options={REQUEST_EXPIRY_DAYS.map((d) => ({ value: String(d), label: `${toPersianDigits(d)} ${f.days}` }))} />
        </Section>
      )}

      <Section title={f.sections.preview}>
        {previewTitle ? (
          <div className="space-y-1 rounded-control bg-brand-50 p-4" aria-live="polite">
            <p className="text-lg font-extrabold">{previewTitle}</p>
            {categoryName && <p className="text-muted">{categoryName}</p>}
            {quantity != null && (
              <p>
                {fa.requests.detail.quantity}: {formatNumber(quantity)} {fa.requests.units[unit] ?? ""}
              </p>
            )}
            {target != null && <p>{fa.requests.detail.target}: {formatToman(target)}</p>}
            {max != null && <p>{fa.requests.detail.max}: {formatToman(max)}</p>}
            {(preview.deliveryCity ?? v("deliveryCity")) && <p>{fa.requests.detail.city}: {preview.deliveryCity ?? v("deliveryCity")}</p>}
          </div>
        ) : (
          <p className="text-muted">{f.previewHint}</p>
        )}
      </Section>

      <p className="rounded-control bg-accent-50 p-4 text-accent-700">{fa.requests.notOrderNotice}</p>

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Link href={cancelHref} className="inline-flex h-12 items-center justify-center rounded-control border border-brand-700 px-8 font-bold text-brand-700 hover:bg-brand-50">
          {f.back}
        </Link>
        <Button type="submit" size="lg" className="flex-1" loading={pending}>
          {mode === "create" ? f.submit : f.save}
        </Button>
      </div>
    </form>
  );
}
