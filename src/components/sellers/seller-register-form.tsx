"use client";

import { useActionState } from "react";
import { CITIES } from "@/domain/cities";
import { LAUNCH_CITY } from "@/lib/launch";
import { BUSINESS_TYPES } from "@/domain/seller-onboarding";
import { fa } from "@/messages/fa";
import { registerSellerAction } from "@/sellers/actions";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField, TextField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.sellerReg;

interface Props {
  defaults?: { storeName?: string; city?: string };
  submitLabel: string;
}

export function SellerRegisterForm({ defaults = {}, submitLabel }: Props) {
  const [state, action, pending] = useActionState(registerSellerAction, initialActionState);
  const v = (name: string, fallback = "") => state.values?.[name] ?? fallback;
  const err = (name: string) => {
    const code = state.errors?.[name];
    return code ? fa.requests.form.fieldErrors[code] : undefined;
  };

  return (
    <form action={action} className="space-y-6" noValidate>
      <FormMessage state={state} />

      <fieldset className="space-y-4">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.storeSection}</legend>
        <TextField name="storeName" label={t.storeName} defaultValue={v("storeName", defaults.storeName)} error={err("storeName")} maxLength={80} required />
        <SelectField
          name="city"
          label={t.city}
          placeholder={t.cityPlaceholder}
          defaultValue={v("city", defaults.city ?? LAUNCH_CITY)}
          error={err("city")}
          options={CITIES.map((c) => ({ value: c, label: c }))}
          required
        />
        <TextareaField name="description" label={t.description} hint={t.descriptionHint} defaultValue={v("description")} error={err("description")} maxLength={500} optional />
        <TextField name="serviceRegions" label={t.serviceRegions} hint={t.serviceRegionsHint} defaultValue={v("serviceRegions")} error={err("serviceRegions")} maxLength={200} optional />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-lg font-extrabold text-brand-900">{t.legalSection}</legend>
        <TextField name="legalName" label={t.legalName} defaultValue={v("legalName")} error={err("legalName")} maxLength={80} required />
        <SelectField
          name="businessType"
          label={t.businessType}
          defaultValue={v("businessType", "individual")}
          error={err("businessType")}
          options={BUSINESS_TYPES.map((b) => ({ value: b, label: t.businessTypes[b] }))}
          required
        />
        <TextField name="licenseNumber" label={t.licenseNumber} hint={t.licenseHint} defaultValue={v("licenseNumber")} error={err("licenseNumber")} dir="ltr" className="text-start" maxLength={30} optional />
      </fieldset>

      <Button type="submit" size="lg" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
