"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { computeSummary } from "@/domain/group-buy";
import { formatToman, toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { registerInterestAction, withdrawInterestAction } from "@/marketplace/actions";
import { initialInterestState } from "@/marketplace/types-actions";
import type { Participation } from "@/marketplace/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { QuantityStepper } from "@/components/ui/quantity-stepper";

interface JoinPanelProps {
  groupBuyId: string;
  /** Unit price at the CURRENT confirmed quantity (server-calculated). */
  unitPriceToman: number;
  shippingFeeToman: number;
  minPerBuyer: number;
  maxPerBuyer: number | null;
  /** null = open for interest; otherwise the (already translated) reason it is closed. */
  closedReason: string | null;
  isAuthenticated: boolean;
  loginHref: string;
  participation: Participation | null;
  /** Set only when payments are enabled: link to the checkout for this group buy. */
  checkoutHref?: string | null;
}

const row = "flex items-center justify-between gap-4";

/**
 * Interest panel. The total shown here is an ESTIMATE for display only: nothing is charged
 * and the server never trusts these numbers (the action only stores a quantity).
 */
export function JoinPanel(props: JoinPanelProps) {
  const { minPerBuyer, maxPerBuyer, participation } = props;
  const [quantity, setQuantity] = useState(participation?.status === "interested" ? participation.quantity : minPerBuyer);
  const [registerState, registerAction, registering] = useActionState(registerInterestAction, initialInterestState);
  const [withdrawState, withdrawAction, withdrawing] = useActionState(withdrawInterestAction, initialInterestState);

  const summary = computeSummary({
    unitPriceToman: props.unitPriceToman,
    quantity,
    shippingFeeToman: props.shippingFeeToman,
  });

  const isConfirmed = participation?.status === "confirmed";
  const hasInterest = participation?.status === "interested";

  return (
    <Card className="space-y-4" aria-labelledby="join-title">
      <h2 id="join-title" className="text-lg font-extrabold text-brand-900">
        {fa.market.detail.joinTitle}
      </h2>

      {props.closedReason ? (
        <p role="status" className="rounded-control bg-black/5 p-3 text-ink">
          {props.closedReason}
        </p>
      ) : isConfirmed ? (
        <p role="status" className="rounded-control bg-brand-100 p-3 font-bold text-brand-700">
          {fa.market.detail.yourConfirmed}
        </p>
      ) : (
        <>
          <div className={row}>
            <span className="font-bold">{fa.market.detail.quantityLabel}</span>
            <QuantityStepper
              value={quantity}
              onChange={setQuantity}
              min={minPerBuyer}
              max={maxPerBuyer ?? 9999}
              label={fa.market.detail.quantityLabel}
            />
          </div>
          {(minPerBuyer > 1 || maxPerBuyer != null) && (
            <p className="text-sm text-muted">
              {fa.market.detail.limitsMin} {toPersianDigits(minPerBuyer)}
              {maxPerBuyer != null ? ` ${fa.market.detail.limitsMax} ${toPersianDigits(maxPerBuyer)}` : ""}{" "}
              {fa.market.detail.perBuyer}
            </p>
          )}

          <dl className="space-y-2 rounded-control bg-brand-50 p-4">
            <div className={row}>
              <dt className="text-muted">{fa.market.detail.unitPrice}</dt>
              <dd className="font-bold">{formatToman(summary.unitPriceToman)}</dd>
            </div>
            <div className={row}>
              <dt className="text-muted">{fa.market.detail.shippingFee}</dt>
              <dd className="font-bold">
                {summary.shippingFeeToman === 0 ? fa.market.card.shippingFree : formatToman(summary.shippingFeeToman)}
              </dd>
            </div>
            <div className={`${row} border-t border-line pt-2`}>
              <dt className="font-bold">{fa.market.detail.estimatedTotal}</dt>
              <dd className="text-lg font-extrabold text-brand-700">{formatToman(summary.totalToman)}</dd>
            </div>
          </dl>

          <p className="text-sm text-muted">{fa.market.detail.noPaymentNote}</p>

          {props.checkoutHref && (
            <Link
              href={`${props.checkoutHref}?quantity=${quantity}`}
              className={buttonVariants({ variant: "primary", size: "lg", fullWidth: true })}
            >
              {fa.orders.checkout.joinAndPay}
            </Link>
          )}

          {props.isAuthenticated ? (
            <form action={registerAction} className="space-y-2">
              <input type="hidden" name="groupBuyId" value={props.groupBuyId} />
              <input type="hidden" name="quantity" value={quantity} />
              <Button type="submit" variant="accent" size="lg" fullWidth loading={registering}>
                {hasInterest ? fa.market.detail.update : fa.market.detail.register}
              </Button>
              {registerState.error && (
                <p role="alert" className="text-sm font-medium text-danger-700">
                  {registerState.error}
                </p>
              )}
              {registerState.message && (
                <p role="status" className="text-sm font-medium text-brand-700">
                  {registerState.message}
                </p>
              )}
            </form>
          ) : (
            <Link href={props.loginHref} className={buttonVariants({ variant: "accent", size: "lg", fullWidth: true })}>
              {fa.market.detail.loginToRegister}
            </Link>
          )}

          {hasInterest && participation && (
            <form action={withdrawAction} className="space-y-2 border-t border-line pt-4">
              <p className="text-sm">
                <span className="font-bold text-brand-700">{fa.market.detail.yourInterest}</span>{" "}
                {fa.market.detail.yourQuantity} {toPersianDigits(participation.quantity)}
              </p>
              <input type="hidden" name="groupBuyId" value={props.groupBuyId} />
              <Button type="submit" variant="ghost" fullWidth loading={withdrawing}>
                {fa.market.detail.withdraw}
              </Button>
              {withdrawState.error && (
                <p role="alert" className="text-sm font-medium text-danger-700">
                  {withdrawState.error}
                </p>
              )}
            </form>
          )}
        </>
      )}
    </Card>
  );
}
