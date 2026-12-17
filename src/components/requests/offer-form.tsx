"use client";

import { useActionState } from "react";
import { OFFER_VALIDITY_DAYS, DEFAULT_OFFER_VALIDITY_DAYS } from "@/domain/request";
import type { FieldErrorCode } from "@/domain/request.schema";
import { toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { submitOfferAction } from "@/requests/actions";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField, TextField } from "@/components/ui/fields";

const o = fa.requests.offer;
const EXTRA_TIER_ROWS = 3;

interface OfferFormProps {
  requestId: string;
  mode: "create" | "edit" | "resubmit";
  /** Stored values of the seller's existing offer (edit / resubmit). Typed-text strings. */
  defaults?: Record<string, string | string[]>;
}

/** Seller offer form. Prices are per unit in toman; tiers are optional volume discounts. */
export function OfferForm({ requestId, mode, defaults = {} }: OfferFormProps) {
  const [state, action, pending] = useActionState(submitOfferAction, initialActionState);

  const v = (name: string, fallback = ""): string => {
    const submitted = state.values?.[name];
    if (submitted !== undefined) return submitted;
    const stored = defaults[name];
    return typeof stored === "string" ? stored : fallback;
  };
  const tierValue = (name: "tierMin" | "tierPrice", i: number): string => {
    const stored = defaults[name];
    return Array.isArray(stored) ? (stored[i] ?? "") : "";
  };
  const err = (name: string): string | undefined => {
    const code: FieldErrorCode | undefined = state.errors?.[name];
    return code ? fa.requests.form.fieldErrors[code] : undefined;
  };
  const num = { inputMode: "numeric" as const, dir: "ltr" as const, className: "text-start" };

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="requestId" value={requestId} />

      {state.error && (
        <p role="alert" className="rounded-control bg-danger-50 p-3 font-medium text-danger-700">
          {state.error}
        </p>
      )}
      {state.ok && state.message && (
        <p role="status" className="rounded-control bg-brand-100 p-3 font-medium text-brand-700">
          {state.message}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="minQuantity" label={o.fields.minQuantity} defaultValue={v("minQuantity", "1")} error={err("minQuantity")} required {...num} />
        <TextField name="availableQuantity" label={o.fields.availableQuantity} defaultValue={v("availableQuantity")} error={err("availableQuantity")} required {...num} />
        <TextField name="baseUnitPrice" label={o.fields.baseUnitPrice} hint={o.fields.baseUnitPriceHint} defaultValue={v("baseUnitPrice")} error={err("baseUnitPrice")} required {...num} />
        <TextField name="shippingFee" label={o.fields.shippingFee} defaultValue={v("shippingFee", "0")} error={err("shippingFee")} required {...num} />
        <TextField name="deliveryDays" label={o.fields.deliveryDays} defaultValue={v("deliveryDays")} error={err("deliveryDays")} required {...num} />
        <TextField name="warrantyMonths" label={o.fields.warrantyMonths} defaultValue={v("warrantyMonths")} error={err("warrantyMonths")} optional {...num} />
        <SelectField
          name="validityDays"
          label={o.fields.validityDays}
          defaultValue={v("validityDays", String(DEFAULT_OFFER_VALIDITY_DAYS))}
          error={err("validityDays")}
          options={OFFER_VALIDITY_DAYS.map((d) => ({ value: String(d), label: `${toPersianDigits(d)} ${fa.requests.form.days}` }))}
        />
      </div>

      <fieldset className="space-y-3 rounded-control border border-line p-4">
        <legend className="px-2 font-bold">{o.fields.tiersTitle}</legend>
        {err("tiers") && (
          <p role="alert" className="text-sm font-medium text-danger-700">
            {err("tiers")}
          </p>
        )}
        {Array.from({ length: EXTRA_TIER_ROWS }).map((_, i) => (
          <div key={i} className="grid gap-3 sm:grid-cols-2">
            <TextField name="tierMin" label={o.fields.tierMin} defaultValue={tierValue("tierMin", i)} optional {...num} />
            <TextField name="tierPrice" label={o.fields.tierPrice} defaultValue={tierValue("tierPrice", i)} optional {...num} />
          </div>
        ))}
      </fieldset>

      <TextareaField name="terms" label={o.fields.terms} placeholder={o.fields.termsPlaceholder} defaultValue={v("terms")} error={err("terms")} optional maxLength={1000} />

      <Button type="submit" variant="accent" size="lg" fullWidth loading={pending}>
        {mode === "create" ? o.submit : mode === "resubmit" ? o.resubmit : o.save}
      </Button>
    </form>
  );
}
