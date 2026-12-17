import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Wallet } from "lucide-react";
import { z } from "zod";
import { requireSession } from "@/auth/session";
import { currentTier } from "@/domain/group-buy";
import { computeOrderAmounts } from "@/domain/order";
import { formatNumber, normalizeDigits } from "@/lib/persian";
import { getDb } from "@/db/client";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getRfqCheckoutInfo } from "@/orders/queries";
import { getPayments } from "@/orders/service";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { CheckoutForm } from "@/components/orders/checkout-form";

export const metadata: Metadata = { title: fa.orders.checkout.offerTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function OfferCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ offerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { offerId } = await params;
  if (!z.string().uuid().safeParse(offerId).success) notFound();
  const session = await requireSession(routes.checkoutOffer(offerId));

  const payments = getPayments();
  if (!payments.enabled) {
    return (
      <Container>
        <EmptyState icon={Wallet} title={fa.orders.paymentsOff} />
      </Container>
    );
  }

  const info = await getRfqCheckoutInfo(getDb(), { userId: session.user.id, offerId });
  if (!info) notFound();
  const back = routes.request(info.requestId);
  if (info.requestStatus !== "offer_selected" || info.selectedOfferId !== offerId || info.offerStatus !== "selected") {
    return (
      <Container>
        <EmptyState
          icon={Wallet}
          title={fa.orders.errors.offer_not_selected}
          action={
            <Link href={back} className={buttonVariants({ variant: "outline" })}>
              {fa.orders.detail.sourceRequest}
            </Link>
          }
        />
      </Container>
    );
  }

  const raw = (await searchParams).quantity;
  const text = normalizeDigits(Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? ""));
  const requested = /^\d{1,6}$/.test(text) ? Number(text) : info.requestQuantity;
  const quantity = Math.min(info.availableQuantity, Math.max(info.minQuantity, requested));
  const amounts = computeOrderAmounts({
    unitPriceToman: currentTier(info.tiers, quantity).unitPriceToman,
    quantity,
    shippingFeeToman: info.shippingFeeToman,
  });
  const c = fa.orders.checkout;

  return (
    <Container className="space-y-6 py-8">
      <Breadcrumb
        items={[
          { label: fa.market.home, href: routes.home },
          { label: info.requestTitle, href: back },
          { label: c.offerTitle },
        ]}
      />
      <h1 className="text-3xl font-extrabold text-brand-900">{c.offerTitle}</h1>

      <Card className="space-y-3">
        <p>
          {fa.requests.offer.sellerLabel}: <strong>{info.sellerName}</strong> · {c.quantityRange} {formatNumber(info.minQuantity)} {c.to}{" "}
          {formatNumber(info.availableQuantity)}
        </p>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="block text-sm font-bold">{c.quantity}</span>
            <input name="quantity" defaultValue={quantity} inputMode="numeric" dir="ltr" className="h-12 w-32 rounded-control border border-line bg-surface px-3" />
          </label>
          <button type="submit" className="inline-flex h-12 items-center rounded-control border border-brand-700 px-5 font-bold text-brand-700 hover:bg-brand-50">
            {fa.market.listing.apply}
          </button>
        </form>
      </Card>

      <CheckoutForm
        kind="offer"
        targetId={offerId}
        idempotencyKey={randomUUID()}
        title={info.requestTitle}
        quantity={quantity}
        unitPriceToman={amounts.unitPriceToman}
        shippingFeeToman={amounts.shippingFeeToman}
        totalToman={amounts.totalToman}
        rules={[payments.policy.buyerCancelUntil === "before_shipping" ? c.ruleCancelBeforeShipping : c.ruleCancelBeforeProcessing]}
        windowMinutes={payments.policy.orderPaymentWindowMinutes}
        sandbox={payments.provider === "test"}
      />
    </Container>
  );
}
