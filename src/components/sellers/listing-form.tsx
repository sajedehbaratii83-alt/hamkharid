"use client";

import { useActionState } from "react";
import { createListingAction } from "@/sellers/actions";
import { MAX_DURATION_DAYS, MAX_TIER_ROWS } from "@/domain/listing";
import { toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField, TextField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.listings;
const num = { inputMode: "numeric" as const, dir: "ltr" as const, className: "text-start" };

export function ListingForm({ categories, imagesEnabled }: { categories: { slug: string; name: string }[]; imagesEnabled: boolean }) {
  const [state, action, pending] = useActionState(createListingAction, initialActionState);
  const v = (name: string, fallback = "") => state.values?.[name] ?? fallback;
  const err = (name: string) => {
    const code = state.errors?.[name];
    return code ? t.fieldErrors[code] : undefined;
  };

  return (
    <form action={action} className="space-y-8" noValidate>
      <FormMessage state={state} />

      <fieldset className="space-y-4">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.productSection}</legend>
        <TextField name="title" label={t.productTitle} defaultValue={v("title")} error={err("title")} maxLength={150} required />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField name="brand" label={t.brand} defaultValue={v("brand")} error={err("brand")} maxLength={60} optional />
          <TextField name="model" label={t.model} defaultValue={v("model")} error={err("model")} maxLength={60} optional />
          <TextField name="warrantyMonths" label={t.warrantyMonths} defaultValue={v("warrantyMonths")} error={err("warrantyMonths")} optional {...num} />
        </div>
        <SelectField
          name="categorySlug"
          label={t.category}
          placeholder={t.categoryPlaceholder}
          defaultValue={v("categorySlug")}
          error={err("categorySlug")}
          options={categories.map((c) => ({ value: c.slug, label: c.name }))}
          required
        />
        <TextareaField name="description" label={t.description} defaultValue={v("description")} error={err("description")} maxLength={5000} required />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.groupSection}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="durationDays" label={t.durationDays} hint={t.durationHint.replace("۶۰", toPersianDigits(MAX_DURATION_DAYS))} defaultValue={v("durationDays", "14")} error={err("durationDays")} required {...num} />
          <TextField name="minTotalQuantity" label={t.minTotalQuantity} defaultValue={v("minTotalQuantity")} error={err("minTotalQuantity")} required {...num} />
          <TextField name="maxTotalQuantity" label={t.maxTotalQuantity} defaultValue={v("maxTotalQuantity")} error={err("maxTotalQuantity")} optional {...num} />
          <TextField name="referencePriceToman" label={t.referencePrice} hint={t.referencePriceHint} defaultValue={v("referencePriceToman")} error={err("referencePriceToman")} optional {...num} />
          <TextField name="minPerBuyer" label={t.minPerBuyer} defaultValue={v("minPerBuyer", "1")} error={err("minPerBuyer")} {...num} />
          <TextField name="maxPerBuyer" label={t.maxPerBuyer} defaultValue={v("maxPerBuyer")} error={err("maxPerBuyer")} optional {...num} />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.tiersSection}</legend>
        <p className="text-sm text-muted">{t.tiersHint}</p>
        {err("tiers") && (
          <p role="alert" className="text-sm font-medium text-danger-700">
            {err("tiers")}
          </p>
        )}
        {Array.from({ length: MAX_TIER_ROWS }, (_, i) => i + 1).map((i) => (
          <div key={i} className="grid items-start gap-3 sm:grid-cols-[5rem_1fr_1fr]">
            <p className="pt-3 font-bold">
              {t.tierRow} {toPersianDigits(i)}
            </p>
            {i === 1 ? (
              <div className="space-y-1.5">
                <span className="block text-sm font-bold">{t.tierMin}</span>
                <p className="flex h-12 items-center rounded-control border border-line bg-black/5 px-4" dir="ltr">
                  {toPersianDigits(1)}
                </p>
              </div>
            ) : (
              <TextField name={`tier${i}Min`} label={t.tierMin} defaultValue={v(`tier${i}Min`)} error={err(`tier${i}Min`)} {...num} />
            )}
            <TextField name={`tier${i}Price`} label={t.tierPrice} defaultValue={v(`tier${i}Price`)} error={err(`tier${i}Price`)} required={i === 1} {...num} />
          </div>
        ))}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.shippingSection}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="shippingFeeToman" label={t.shippingFee} hint={t.shippingHint} defaultValue={v("shippingFeeToman", "0")} error={err("shippingFeeToman")} {...num} />
          <TextField name="coverage" label={t.coverage} defaultValue={v("coverage")} error={err("coverage")} maxLength={120} optional />
          <TextField name="deliveryDaysMin" label={t.deliveryDaysMin} defaultValue={v("deliveryDaysMin")} error={err("deliveryDaysMin")} optional {...num} />
          <TextField name="deliveryDaysMax" label={t.deliveryDaysMax} defaultValue={v("deliveryDaysMax")} error={err("deliveryDaysMax")} optional {...num} />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.imagesSection}</legend>
        {imagesEnabled ? (
          <>
            <p className="text-sm text-muted">{t.imagesHint}</p>
            <input
              type="file"
              name="images"
              accept="image/jpeg,image/png,image/webp"
              multiple
              aria-label={t.imagesSection}
              className="block w-full rounded-control border border-line bg-surface p-3"
            />
          </>
        ) : (
          <p className="rounded-control bg-accent-50 p-3 text-accent-700">{t.imagesOff}</p>
        )}
      </fieldset>

      <Button type="submit" size="lg" loading={pending}>
        {t.submit}
      </Button>
    </form>
  );
}
