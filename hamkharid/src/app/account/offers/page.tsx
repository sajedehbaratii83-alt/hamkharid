import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/auth/session";
import { offerDisplayStatus } from "@/domain/request";
import { formatJalaliDate } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getMyOffers } from "@/requests/service";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { OfferStatusChip } from "@/components/requests/status-chips";

export const metadata: Metadata = { title: fa.requests.my.offersTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MyOffersPage() {
  const session = await requireSession(routes.myOffers);
  const { seller, offers } = await getMyOffers(session.user.id);
  const t = fa.requests.my;
  const now = new Date();

  return (
    <Container className="space-y-6 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-extrabold text-brand-900">{t.offersTitle}</h1>

        {!seller ? (
          <Card>
            <p className="text-muted">{t.notSeller}</p>
          </Card>
        ) : offers.length === 0 ? (
          <Card>
            <p className="text-muted">{t.noOffers}</p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {offers.map((offer) => (
              <li key={offer.offerId}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <Link href={routes.request(offer.requestId)} className="text-lg font-bold text-ink hover:underline">
                      {offer.requestTitle}
                    </Link>
                    <p className="text-sm text-muted">
                      {t.expiresLabel} {formatJalaliDate(offer.expiresAt)}
                    </p>
                  </div>
                  <OfferStatusChip
                    status={offerDisplayStatus(
                      { status: offer.status, expiresAt: offer.expiresAt, isSelectedOffer: offer.isSelected },
                      offer.requestStatus,
                      now,
                    )}
                  />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
}
