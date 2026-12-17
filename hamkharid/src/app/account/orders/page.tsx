import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { formatJalaliDate, formatToman } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { listOrdersForBuyer } from "@/orders/queries";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { OrderStatusChip } from "@/components/orders/status-chip";

export const metadata: Metadata = { title: fa.orders.list.title, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MyOrdersPage() {
  const session = await requireSession(routes.myOrders);
  const orders = await listOrdersForBuyer(getDb(), { userId: session.user.id });
  const t = fa.orders.list;

  return (
    <Container className="space-y-6 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
        {orders.length === 0 ? (
          <Card>
            <p className="text-muted">{t.empty}</p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <Link href={routes.order(o.id)} className="text-lg font-bold text-ink hover:underline">
                      {o.itemTitle}
                    </Link>
                    <p className="text-sm text-muted">
                      {t.code}: <bdi dir="ltr">{o.publicCode}</bdi> · {fa.orders.type[o.type]} · {formatToman(o.totalToman)} ·{" "}
                      {formatJalaliDate(o.createdAt)}
                    </p>
                  </div>
                  <OrderStatusChip status={o.status} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
}
