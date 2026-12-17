"use client";

import { useActionState, useState } from "react";
import { fa } from "@/messages/fa";
import {
  cancelRequestAction,
  selectOfferAction,
  unselectOfferAction,
  withdrawOfferAction,
  supportRequestAction,
  withdrawSupportAction,
} from "@/requests/actions";
import { initialActionState } from "@/requests/types-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { toPersianDigits } from "@/lib/persian";
import Link from "next/link";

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

/** Buyer: select an offer. Sends the version the buyer SAW so a late seller edit cannot slip through. */
export function SelectOfferForm({ requestId, offerId, version, disabled }: { requestId: string; offerId: string; version: number; disabled: boolean }) {
  const [state, action, pending] = useActionState(selectOfferAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="offerId" value={offerId} />
      <input type="hidden" name="version" value={version} />
      <Button type="submit" fullWidth loading={pending} disabled={disabled}>
        {fa.requests.offer.select}
      </Button>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

/** Buyer: undo the selection (allowed until an order exists). */
export function UnselectOfferForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(unselectOfferAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" variant="outline" loading={pending}>
        {fa.requests.detail.unselect}
      </Button>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

/** Buyer: cancel the request with an explicit confirmation step. */
export function CancelRequestForm({ requestId }: { requestId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(cancelRequestAction, initialActionState);

  if (!confirming) {
    return (
      <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
        {fa.requests.detail.cancel}
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-2 rounded-control border border-danger-700/30 bg-danger-50 p-4">
      <input type="hidden" name="requestId" value={requestId} />
      <p className="text-sm text-danger-700">{fa.requests.detail.cancelHelp}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="accent" loading={pending}>
          {fa.requests.detail.cancelConfirm}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
          {fa.requests.form.back}
        </Button>
      </div>
      <Feedback error={state.error} />
    </form>
  );
}

/** Seller: withdraw their own (not yet selected) offer. */
export function WithdrawOfferForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(withdrawOfferAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" variant="outline" loading={pending}>
        {fa.requests.offer.withdraw}
      </Button>
      <Feedback error={state.error} message={state.message} />
    </form>
  );
}

/** Other buyers: add/update/remove their non-binding demand on a request. */
export function DemandPanel({
  requestId,
  open,
  isAuthenticated,
  loginHref,
  mine,
}: {
  requestId: string;
  open: boolean;
  isAuthenticated: boolean;
  loginHref: string;
  mine: number | null;
}) {
  const [quantity, setQuantity] = useState(mine ?? 1);
  const [joinState, joinAction, joining] = useActionState(supportRequestAction, initialActionState);
  const [leaveState, leaveAction, leaving] = useActionState(withdrawSupportAction, initialActionState);
  const d = fa.requests.demand;

  if (!open) return null;
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-extrabold text-brand-900">{d.title}</h3>
      <p className="text-muted">{d.text}</p>
      {!isAuthenticated ? (
        <Link href={loginHref} className={buttonVariants({ variant: "accent", fullWidth: true })}>
          {d.login}
        </Link>
      ) : (
        <>
          <form action={joinAction} className="space-y-3">
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="quantity" value={quantity} />
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold">{d.quantity}</span>
              <QuantityStepper value={quantity} onChange={setQuantity} min={1} max={10000} label={d.quantity} />
            </div>
            <Button type="submit" variant="accent" fullWidth loading={joining}>
              {mine != null ? d.update : d.join}
            </Button>
            <Feedback error={joinState.error} message={joinState.message} />
          </form>
          {mine != null && (
            <form action={leaveAction} className="space-y-2 border-t border-line pt-3">
              <input type="hidden" name="requestId" value={requestId} />
              <p className="text-sm">
                <span className="font-bold text-brand-700">{d.yours}</span> {toPersianDigits(mine)}
              </p>
              <Button type="submit" variant="ghost" fullWidth loading={leaving}>
                {d.withdraw}
              </Button>
              <Feedback error={leaveState.error} message={leaveState.message} />
            </form>
          )}
        </>
      )}
    </div>
  );
}
