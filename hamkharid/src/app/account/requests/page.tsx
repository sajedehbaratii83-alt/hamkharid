import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/auth/session";
import { formatJalaliDate, formatNumber, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getMyRequests } from "@/requests/service";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { RequestStatusChip } from "@/components/requests/status-chips";

export const metadata: Metadata = { title: fa.requests.my.requestsTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MyRequestsPage() {
  const session = await requireSession(routes.myRequests);
  const items = await getMyRequests(session.user.id);
  const t = fa.requests.my;

  return (
    <Container className="space-y-6 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-brand-900">{t.requestsTitle}</h1>
          <Link href={routes.newRequest} className={buttonVariants()}>
            {fa.requests.listing.newRequest}
          </Link>
        </div>

        {items.length === 0 ? (
          <Card>
            <p className="text-muted">{t.noRequests}</p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {items.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <Link href={routes.request(r.id)} className="text-lg font-bold text-ink hover:underline">
                      {r.title}
                    </Link>
                    <p className="text-sm text-muted">
                      {formatNumber(r.quantity)} {fa.requests.units[r.unit]} · {t.offersLabel}: {toPersianDigits(r.activeOfferCount)} ·{" "}
                      {t.demandLabel}: {formatNumber(r.demandQuantity)} · {t.expiresLabel} {formatJalaliDate(r.expiresAt)}
                    </p>
                  </div>
                  <RequestStatusChip status={r.displayStatus} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
}
