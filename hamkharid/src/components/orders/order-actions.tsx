"use client";

import { useActionState, useState } from "react";
import { fa } from "@/messages/fa";
import { cancelOrderAction, confirmDeliveryAction, devSimulatePaymentAction, payOrderAction, shipOrderAction, startProcessingAction } from "@/orders/actions";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";

function Feedback({ error, message }: { error?: string; message?: string }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm font-medium text-brand-700">
          {message}
        </p>
      )}
    </>
  );
}

export function PayOrderForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(payOrderAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" variant="accent" loading={pending}>
        {fa.orders.detail.payNow}
      </Button>
      <Feedback error={state.error} />
    </form>
  );
}

/** Cancel with an explicit confirmation step that says whether money is refunded. */
export function CancelOrderForm({ orderId, willRefund }: { orderId: string; willRefund: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(cancelOrderAction, initialActionState);
  if (!confirming) {
    return (
      <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
        {fa.orders.detail.cancel}
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-2 rounded-control border border-danger-700/30 bg-danger-50 p-4">
      <input type="hidden" name="orderId" value={orderId} />
      <p className="text-sm text-danger-700">{willRefund ? fa.orders.detail.cancelWithRefund : fa.orders.detail.cancelNoRefund}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="accent" loading={pending}>
          {fa.orders.detail.cancelConfirm}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
          {fa.requests.form.back}
        </Button>
      </div>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

export function ConfirmDeliveryForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(confirmDeliveryAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" loading={pending}>
        {fa.orders.detail.confirmDelivery}
      </Button>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

export function StartProcessingForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(startProcessingAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" loading={pending}>
        {fa.orders.sales.startProcessing}
      </Button>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

export function ShipOrderForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(shipOrderAction, initialActionState);
  const s = fa.orders.sales;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="carrier" label={s.carrierLabel} required maxLength={60} />
        <TextField name="trackingCode" label={s.trackingLabel} required maxLength={60} dir="ltr" className="text-start" />
      </div>
      <TextField name="note" label={s.noteLabel} optional maxLength={300} />
      <Button type="submit" loading={pending}>
        {s.ship}
      </Button>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

/** DEV gateway buttons. */
export function DevGatewayButtons({ refValue }: { refValue: string }) {
  const [state, formAction, pending] = useActionState(devSimulatePaymentAction, initialActionState);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="ref" value={refValue} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="result" value="succeeded" loading={pending}>
          {fa.orders.dev.success}
        </Button>
        <Button type="submit" name="result" value="failed" variant="outline" loading={pending}>
          {fa.orders.dev.fail}
        </Button>
      </div>
      <Feedback error={state.error} />
    </form>
  );
}
