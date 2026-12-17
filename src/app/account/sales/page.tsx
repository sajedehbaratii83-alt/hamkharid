import type { Metadata } from "next";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { formatJalaliDate, formatNumber, formatToman, toPersianDigits } from "@/lib/persian";
import { formatIranMobile } from "@/lib/phone";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getSellerIdentity } from "@/requests/queries";
import { getOrderForSeller, listOrdersForSeller } from "@/orders/queries";
import type { OrderDetail, OrderSummary } from "@/orders/types";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { ShipOrderForm, StartProcessingForm } from "@/components/orders/order-actions";
import { OrderStatusChip } from "@/components/orders/status-chip";

export const metadata: Metadata = { title: fa.orders.sales.title, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const session = await requireSession(routes.mySales);
  const sql = getDb();
  const seller = await getSellerIdentity(sql, session.user.id);
  const t = fa.orders.sales;

  if (!seller || !seller.verified || !seller.hasSellerRole) {
    return (
      <Container className="py-12">
        <Card className="mx-auto max-w-xl">
          <p className="text-muted">{t.notSeller}</p>
        </Card>
      </Container>
    );
  }

  const orders: OrderSummary[] = await listOrdersForSeller(sql, { sellerProfileId: seller.sellerProfileId });
  // Only actionable orders need the full detail (address, shipment).
  const actionable = orders.filter((o) => o.status === "paid" || o.status === "processing" || o.status === "shipped");
  const details = new Map<string, OrderDetail>();
  for (const o of actionable) {
    const detail = await getOrderForSeller(sql, { orderId: o.id, sellerProfileId: seller.sellerProfileId });
    if (detail) details.set(o.id, detail);
  }

  return (
    <Container className="space-y-6 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
        {orders.length === 0 ? (
          <Card>
            <p className="text-muted">{t.empty}</p>
          </Card>
        ) : (
          <ul className="space-y-4">
            {orders.map((o) => {
              const detail = details.get(o.id);
              return (
                <li key={o.id}>
                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-lg font-bold">{o.itemTitle}</p>
                        <p className="text-sm text-muted">
                          <bdi dir="ltr">{o.publicCode}</bdi> · {fa.orders.type[o.type]} · {formatNumber(o.quantity)} · {formatToman(o.totalToman)} ·{" "}
                          {formatJalaliDate(o.createdAt)}
                        </p>
                      </div>
                      <OrderStatusChip status={o.status} />
                    </div>

                    {o.status === "awaiting_group" && <p className="text-sm text-muted">{t.addressHidden}</p>}

                    {detail?.address && (
                      <div className="rounded-control bg-brand-50 p-3 text-sm">
                        <p className="font-bold">{detail.address.recipient} · <bdi dir="ltr">{formatIranMobile(detail.address.phoneE164)}</bdi></p>
                        <p>{detail.address.city}، {detail.address.address} · <bdi dir="ltr">{toPersianDigits(detail.address.postalCode)}</bdi></p>
                      </div>
                    )}

                    {o.status === "paid" && <StartProcessingForm orderId={o.id} />}
                    {o.status === "processing" && <ShipOrderForm orderId={o.id} />}
                    {o.status === "shipped" && detail?.shipment && (
                      <p className="text-sm">
                        {fa.orders.detail.carrier}: {detail.shipment.carrier} · {fa.orders.detail.tracking}: <bdi dir="ltr">{detail.shipment.trackingCode}</bdi>
                      </p>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Container>
  );
}
