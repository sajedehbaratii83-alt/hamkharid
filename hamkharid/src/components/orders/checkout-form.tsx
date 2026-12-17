"use client";

import { useActionState } from "react";
import type { FieldErrorCode } from "@/domain/request.schema";
import { formatNumber, formatToman } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { startGroupBuyCheckoutAction, startRfqCheckoutAction } from "@/orders/actions";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextareaField, TextField } from "@/components/ui/fields";

const c = fa.orders.checkout;

interface CheckoutFormProps {
  kind: "group" | "offer";
  /** groupBuyId or offerId */
  targetId: string;
  /** One per rendered form: makes double-clicks and retries create ONE order. */
  idempotencyKey: string;
  title: string;
  quantity: number;
  unitPriceToman: number;
  shippingFeeToman: number;
  totalToman: number;
  /** Rules that apply to this purchase (derived from the payment policy on the server). */
  rules: string[];
  windowMinutes: number;
  sandbox: boolean;
}

/** Address + summary. The amounts shown are for information: the server recomputes everything. */
export function CheckoutForm(props: CheckoutFormProps) {
  const [state, action, pending] = useActionState(props.kind === "group" ? startGroupBuyCheckoutAction : startRfqCheckoutAction, initialActionState);
  const v = (name: string) => state.values?.[name] ?? "";
  const err = (name: string): string | undefined => {
    const code: FieldErrorCode | undefined = state.errors?.[name];
    return code ? fa.requests.form.fieldErrors[code] : undefined;
  };
  const num = { dir: "ltr" as const, className: "text-start", inputMode: "numeric" as const };

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" noValidate>
      <input type="hidden" name={props.kind === "group" ? "groupBuyId" : "offerId"} value={props.targetId} />
      <input type="hidden" name="idempotencyKey" value={props.idempotencyKey} />
      <input type="hidden" name="quantity" value={props.quantity} />

      <Card className="space-y-4">
        <h2 className="text-lg font-extrabold text-brand-900">{c.addressTitle}</h2>
        {state.error && (
          <p role="alert" className="rounded-control bg-danger-50 p-3 font-medium text-danger-700">
            {state.error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="recipient" label={c.fields.recipient} defaultValue={v("recipient")} error={err("recipient")} required maxLength={80} autoComplete="name" />
          <TextField name="phone" label={c.fields.phone} defaultValue={v("phone")} error={err("phone")} required type="tel" autoComplete="tel" {...num} />
          <TextField name="city" label={c.fields.city} defaultValue={v("city")} error={err("city")} required maxLength={60} autoComplete="address-level2" />
          <TextField name="postalCode" label={c.fields.postalCode} defaultValue={v("postalCode")} error={err("postalCode")} required autoComplete="postal-code" {...num} />
        </div>
        <TextareaField name="address" label={c.fields.address} defaultValue={v("address")} error={err("address")} required maxLength={300} />
      </Card>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="space-y-3">
          <h2 className="text-lg font-extrabold text-brand-900">{c.summary}</h2>
          <p className="font-bold">{props.title}</p>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{c.unitPrice}</dt>
              <dd className="font-bold">{formatToman(props.unitPriceToman)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{c.quantity}</dt>
              <dd className="font-bold">{formatNumber(props.quantity)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{c.shipping}</dt>
              <dd className="font-bold">{props.shippingFeeToman === 0 ? fa.market.card.shippingFree : formatToman(props.shippingFeeToman)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
              <dt className="font-bold">{c.total}</dt>
              <dd className="font-extrabold text-brand-700">{formatToman(props.totalToman)}</dd>
            </div>
          </dl>
        </Card>

        <Card tone="accent" className="space-y-2 text-sm">
          <h3 className="font-extrabold text-brand-900">{c.rulesTitle}</h3>
          <ul className="list-disc space-y-1 ps-5">
            {props.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
            <li>
              {c.windowNote} {formatNumber(props.windowMinutes)} {c.minutes}
            </li>
          </ul>
        </Card>

        {props.sandbox && (
          <p role="note" className="rounded-control border border-dashed border-accent-600 bg-accent-50 p-3 text-sm text-accent-700">
            {fa.orders.sandbox}
          </p>
        )}
        <Button type="submit" variant="accent" size="lg" fullWidth loading={pending}>
          {c.payNow}
        </Button>
      </aside>
    </form>
  );
}
