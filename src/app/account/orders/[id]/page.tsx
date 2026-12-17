import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { decideBuyerCancel } from "@/domain/order";
import { formatJalaliDate, formatNumber, formatToman, toPersianDigits } from "@/lib/persian";
import { formatIranMobile } from "@/lib/phone";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getOrderForBuyer } from "@/orders/queries";
import { getPayments, reconcileForBuyer } from "@/orders/service";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { CancelOrderForm, ConfirmDeliveryForm, PayOrderForm } from "@/components/orders/order-actions";
import { OrderStatusChip } from "@/components/orders/status-chip";

export const metadata: Metadata = { title: fa.orders.detail.title, robots: { index: false } };
export const dynamic = "force-dynamic";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end font-medium">{children}</dd>
    </div>
  );
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const session = await requireSession(routes.order(id));
  const sql = getDb();
  const payments = getPayments();

  let order = await getOrderForBuyer(sql, { orderId: id, userId: session.user.id });
  if (!order) notFound();

  // Coming back from the gateway: the redirect proves nothing, so ask the provider before showing a status.
  const initiated = order.payments.filter((p) => p.status === "initiated");
  const latest = initiated[initiated.length - 1];
  if (order.status === "pending_payment" && latest && payments.enabled) {
    await reconcileForBuyer(latest.id, session.user.id);
    order = (await getOrderForBuyer(sql, { orderId: id, userId: session.user.id })) ?? order;
  }

  const now = new Date();
  const d = fa.orders.detail;
  const cancel = payments.enabled ? decideBuyerCancel({ status: order.status, type: order.type }, payments.policy) : null;
  const canPay = payments.enabled && order.status === "pending_payment" && order.paymentExpiresAt !== null && order.paymentExpiresAt.getTime() > now.getTime();
  const stillPending = order.status === "pending_payment" && order.payments.some((p) => p.status === "initiated");

  return (
    <Container className="space-y-6 py-10">
      <Breadcrumb items={[{ label: fa.market.home, href: routes.home }, { label: fa.orders.list.title, href: routes.myOrders }, { label: order.publicCode }]} />

      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-brand-900">{d.title}</h1>
          <OrderStatusChip status={order.status} />
        </header>

        {order.status === "awaiting_group" && <p role="status" className="rounded-control bg-info-100 p-4 text-info-700">{d.waitingGroup}</p>}
        {stillPending && <p role="status" className="rounded-control bg-accent-50 p-4 text-accent-700">{d.paymentPending}</p>}
        {order.refunds.length > 0 && <p role="note" className="rounded-control bg-brand-50 p-4">{d.refundNote}</p>}

        <Card className="space-y-2">
          <dl className="divide-y divide-line">
            <Row label={fa.orders.list.code}><bdi dir="ltr">{order.publicCode}</bdi></Row>
            <Row label={fa.orders.type[order.type]}>
              {order.groupPurchaseId ? (
                <Link href={routes.groupBuy(order.groupPurchaseId)} className="text-brand-700 underline underline-offset-4">{d.sourceGroup}</Link>
              ) : order.requestId ? (
                <Link href={routes.request(order.requestId)} className="text-brand-700 underline underline-offset-4">{d.sourceRequest}</Link>
              ) : null}
            </Row>
            <Row label={d.item}>{order.itemTitle}</Row>
            <Row label={d.unitPrice}>{formatToman(order.unitPriceToman)}</Row>
            <Row label={d.quantity}>{formatNumber(order.quantity)}</Row>
            <Row label={d.subtotal}>{formatToman(order.subtotalToman)}</Row>
            <Row label={d.shipping}>{order.shippingFeeToman === 0 ? fa.market.card.shippingFree : formatToman(order.shippingFeeToman)}</Row>
            <Row label={d.total}><strong className="text-brand-700">{formatToman(order.totalToman)}</strong></Row>
            {order.status === "pending_payment" && order.paymentExpiresAt && <Row label={d.payBefore}>{formatJalaliDate(order.paymentExpiresAt)}</Row>}
          </dl>
        </Card>

        {order.address && (
          <Card className="space-y-1">
            <h2 className="text-lg font-extrabold text-brand-900">{d.address}</h2>
            <p>{order.address.recipient} · <bdi dir="ltr">{formatIranMobile(order.address.phoneE164)}</bdi></p>
            <p className="text-muted">{order.address.city}، {order.address.address} · <bdi dir="ltr">{toPersianDigits(order.address.postalCode)}</bdi></p>
          </Card>
        )}

        {order.shipment && (
          <Card className="space-y-1">
            <h2 className="text-lg font-extrabold text-brand-900">{d.shipment}</h2>
            <p>{d.carrier}: {order.shipment.carrier}</p>
            <p>{d.tracking}: <bdi dir="ltr">{order.shipment.trackingCode}</bdi></p>
            {order.shipment.note && <p className="text-muted">{order.shipment.note}</p>}
          </Card>
        )}

        <div className="flex flex-wrap items-start gap-3">
          {canPay && <PayOrderForm orderId={order.id} />}
          {order.status === "shipped" && <ConfirmDeliveryForm orderId={order.id} />}
          {cancel?.allowed && <CancelOrderForm orderId={order.id} willRefund={cancel.refund} />}
          <Link href={routes.myOrders} className={buttonVariants({ variant: "outline" })}>{d.backToList}</Link>
        </div>

        {order.payments.length > 0 && (
          <Card className="space-y-2">
            <h2 className="text-lg font-extrabold text-brand-900">{d.payment}</h2>
            <ul className="divide-y divide-line text-sm">
              {order.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2">
                  <span>{formatJalaliDate(p.createdAt)} · {formatToman(p.amountToman)}</span>
                  <span className="font-bold">{fa.orders.paymentStatus[p.status]}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {order.refunds.length > 0 && (
          <Card className="space-y-2">
            <h2 className="text-lg font-extrabold text-brand-900">{d.refunds}</h2>
            <ul className="divide-y divide-line text-sm">
              {order.refunds.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-2">
                  <span>{formatToman(r.amountToman)} · {fa.orders.refundReason[r.reason as keyof typeof fa.orders.refundReason] ?? r.reason}</span>
                  <span className="font-bold">{fa.orders.refundStatus[r.status]}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="space-y-2">
          <h2 className="text-lg font-extrabold text-brand-900">{d.timeline}</h2>
          <ol className="space-y-2 text-sm">
            {order.events.map((e, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>{fa.orders.status[e.toStatus]}</span>
                <span className="text-muted">{formatJalaliDate(e.at)}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </Container>
  );
}
