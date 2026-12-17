"use client";

import { useActionState } from "react";
import { createTicketAction } from "@/support/actions";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField, TextField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.support;

export function TicketForm({ orders }: { orders: { id: string; code: string; item: string }[] }) {
  const [state, action, pending] = useActionState(createTicketAction, initialActionState);
  const v = (name: string, fallback = "") => state.values?.[name] ?? fallback;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <SelectField
        name="category"
        label={t.category}
        defaultValue={v("category", "other")}
        options={(["order", "payment", "seller", "account", "other"] as const).map((c) => ({ value: c, label: t.categories[c] }))}
        required
      />
      {orders.length > 0 && (
        <SelectField
          name="orderId"
          label={t.orderCode}
          defaultValue={v("orderId")}
          options={[{ value: "", label: t.orderNone }, ...orders.map((o) => ({ value: o.id, label: `${o.code} — ${o.item}` }))]}
          optional
        />
      )}
      <TextField name="subject" label={t.subject} defaultValue={v("subject")} maxLength={120} required />
      <TextareaField name="body" label={t.body} defaultValue={v("body")} maxLength={2000} required />
      <Button type="submit" loading={pending}>
        {t.submit}
      </Button>
    </form>
  );
}
