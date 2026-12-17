"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/buyers/actions";
import { CITIES } from "@/domain/cities";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.buyerDash;

export function ProfileForm({ displayName, defaultCity }: { displayName: string | null; defaultCity: string | null }) {
  const [state, action, pending] = useActionState(updateProfileAction, initialActionState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="displayName" label={t.displayName} hint={t.displayNameHint} defaultValue={displayName ?? ""} maxLength={60} optional />
        <SelectField
          name="defaultCity"
          label={t.defaultCity}
          placeholder={t.cityPlaceholder}
          defaultValue={defaultCity ?? ""}
          options={CITIES.map((c) => ({ value: c, label: c }))}
          optional
        />
      </div>
      <Button type="submit" loading={pending}>
        {t.save}
      </Button>
    </form>
  );
}
