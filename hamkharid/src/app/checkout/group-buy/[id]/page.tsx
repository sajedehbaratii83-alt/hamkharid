import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/auth/session";
import { computeOrderAmounts } from "@/domain/order";
import { normalizeDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getGroupBuy } from "@/marketplace/service";
import { groupCheckoutRules } from "@/orders/rules";
import { getPayments } from "@/orders/service";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { CheckoutForm } from "@/components/orders/checkout-form";
import { Wallet } from "lucide-react";

export const metadata: Metadata = { title: fa.orders.checkout.groupTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function GroupBuyCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await requireSession(routes.checkoutGroupBuy(id));

  const payments = getPayments();
  if (!payments.enabled) {
    return (
      <Container>
        <EmptyState
          icon={Wallet}
          title={fa.orders.paymentsOff}
          action={
            <Link href={routes.groupBuy(id)} className={buttonVariants({ variant: "outline" })}>
              {fa.orders.detail.sourceGroup}
            </Link>
          }
        />
      </Container>
    );
  }

  const item = await getGroupBuy(id);
  if (!item) notFound();

  const rawQuantity = (await searchParams).quantity;
  const quantityText = normalizeDigits(Array.isArray(rawQuantity) ? (rawQuantity[0] ?? "") : (rawQuantity ?? ""));
  const requested = /^\d{1,5}$/.test(quantityText) ? Number(quantityText) : item.minPerBuyer;
  const quantity = Math.min(item.maxPerBuyer ?? 10_000, Math.max(item.minPerBuyer, requested));
  const amounts = computeOrderAmounts({ unitPriceToman: item.currentUnitPriceToman, quantity, shippingFeeToman: item.shippingFeeToman });

  return (
    <Container className="space-y-6 py-8">
      <Breadcrumb
        items={[
          { label: fa.market.home, href: routes.home },
          { label: item.title, href: routes.groupBuy(id) },
          { label: fa.orders.checkout.groupTitle },
        ]}
      />
      <h1 className="text-3xl font-extrabold text-brand-900">{fa.orders.checkout.groupTitle}</h1>
      <CheckoutForm
        kind="group"
        targetId={id}
        idempotencyKey={randomUUID()}
        title={item.title}
        quantity={quantity}
        unitPriceToman={amounts.unitPriceToman}
        shippingFeeToman={amounts.shippingFeeToman}
        totalToman={amounts.totalToman}
        rules={groupCheckoutRules(payments.policy)}
        windowMinutes={payments.policy.orderPaymentWindowMinutes}
        sandbox={payments.provider === "test"}
      />
    </Container>
  );
}
