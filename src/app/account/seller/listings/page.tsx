import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { formatJalaliDate, formatNumber } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getSellerOverview, listSellerListings } from "@/sellers/queries";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";
import { CancelListingButton } from "@/components/sellers/cancel-listing-button";

export const metadata: Metadata = { title: fa.listings.title, robots: { index: false } };
export const dynamic = "force-dynamic";

const TONES: Record<string, ChipTone> = {
  active: "success",
  threshold_reached: "success",
  closed_successful: "info",
  expired_failed: "neutral",
  cancelled: "neutral",
  draft: "neutral",
};

export default async function SellerListingsPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const session = await requireSession(routes.sellerListings);
  const sql = getDb();
  const t = fa.listings;
  const seller = await getSellerOverview(sql, session.user.id);
  const created = (await searchParams).created === "1";

  if (!seller) {
    return (
      <Container className="py-12">
        <Card className="mx-auto max-w-xl space-y-4">
          <p>{fa.sellerDash.registerFirst}</p>
          <Link href={routes.sellerRegister} className={buttonVariants()}>
            {fa.sellerReg.title}
          </Link>
        </Card>
      </Container>
    );
  }
  const listings = await listSellerListings(sql, seller.id);

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
          {seller.status === "verified" && (
            <Link href={routes.sellerNewListing} className={buttonVariants({ variant: "accent" })}>
              {fa.sellerDash.newListing}
            </Link>
          )}
        </div>
        {created && (
          <p role="status" className="rounded-control bg-brand-100 p-3 font-medium text-brand-700">
            {t.published}
          </p>
        )}
        <p className="text-sm text-muted">{t.cancelRules}</p>

        {listings.length === 0 ? (
          <Card className="space-y-1">
            <p className="font-bold">{t.empty}</p>
            <p className="text-muted">{t.emptyHint}</p>
          </Card>
        ) : (
          <ul className="space-y-4">
            {listings.map((l) => {
              const removed = l.productStatus === "removed";
              return (
                <li key={l.groupBuyId}>
                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-bold">{l.title}</h2>
                      <div className="flex flex-wrap gap-2">
                        <Chip tone={TONES[l.status] ?? "neutral"}>{t.statuses[l.status as keyof typeof t.statuses] ?? l.status}</Chip>
                        {removed && <Chip tone="danger">{t.removedBadge}</Chip>}
                      </div>
                    </div>
                    <p className="text-sm text-muted">
                      {t.confirmedOf.replace("{confirmed}", formatNumber(l.confirmedQuantity)).replace("{min}", formatNumber(l.minTotalQuantity))}
                      {" · "}
                      {t.endsAt}: {formatJalaliDate(l.endsAt)}
                    </p>
                    <div className="flex flex-wrap items-start gap-3">
                      {!removed && (
                        <Link href={routes.groupBuy(l.groupBuyId)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                          {t.view}
                        </Link>
                      )}
                      {(l.status === "active" || l.status === "draft") && <CancelListingButton groupBuyId={l.groupBuyId} />}
                    </div>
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
