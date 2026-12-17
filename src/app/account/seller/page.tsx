import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { formatNumber, formatToman } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getSellerOverview, getSellerStats } from "@/sellers/queries";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = { title: fa.sellerDash.title, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SellerDashboardPage() {
  const session = await requireSession(routes.sellerDashboard);
  const sql = getDb();
  const t = fa.sellerDash;
  const seller = await getSellerOverview(sql, session.user.id);

  if (!seller) {
    return (
      <Container className="py-12">
        <Card className="mx-auto max-w-xl space-y-4">
          <p>{t.registerFirst}</p>
          <Link href={routes.sellerRegister} className={buttonVariants()}>
            {fa.sellerReg.title}
          </Link>
        </Card>
      </Container>
    );
  }

  if (seller.status !== "verified") {
    return (
      <Container className="py-12">
        <Card className="mx-auto max-w-xl space-y-4">
          <h1 className="text-xl font-extrabold">{t.notActiveTitle}</h1>
          <Chip tone={seller.status === "pending" ? "info" : "danger"}>{fa.sellerReg.statuses[seller.status]}</Chip>
          <p>{t.notActiveText}</p>
          <Link href={routes.sellerRegister} className={buttonVariants({ variant: "outline" })}>
            {fa.sellerReg.statusTitle}
          </Link>
        </Card>
      </Container>
    );
  }

  const stats = await getSellerStats(sql, seller.id);
  const cards = [
    { label: t.activeListings, value: formatNumber(stats.activeListings) },
    { label: t.confirmedQuantity, value: formatNumber(stats.confirmedQuantity) },
    { label: t.openOffers, value: formatNumber(stats.openOffers) },
    { label: t.ordersToHandle, value: formatNumber(stats.ordersToHandle) },
    { label: t.completedOrders, value: formatNumber(stats.completedOrders) },
    { label: t.completedValue, value: formatToman(stats.completedValueToman), hint: t.completedValueHint },
  ];

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
            <p className="text-muted">{seller.storeName}</p>
          </div>
          <Link href={routes.sellerNewListing} className={buttonVariants({ variant: "accent" })}>
            {t.newListing}
          </Link>
        </div>

        <section aria-labelledby="stats" className="space-y-3">
          <h2 id="stats" className="text-lg font-bold">
            {t.statsTitle}
          </h2>
          <p className="text-sm text-muted">{t.statsNote}</p>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {cards.map((c) => (
              <li key={c.label}>
                <Card className="h-full">
                  <p className="text-2xl font-extrabold text-brand-900">{c.value}</p>
                  <p className="mt-1 text-sm text-muted">{c.label}</p>
                  {c.hint && <p className="mt-2 text-xs text-muted">{c.hint}</p>}
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="links" className="space-y-3">
          <h2 id="links" className="text-lg font-bold">
            {t.linksTitle}
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link href={routes.sellerListings} className={buttonVariants({ variant: "outline" })}>
              {t.listings}
            </Link>
            <Link href={routes.myOffers} className={buttonVariants({ variant: "outline" })}>
              {t.offers}
            </Link>
            <Link href={routes.mySales} className={buttonVariants({ variant: "outline" })}>
              {t.sales}
            </Link>
            <Link href={`/stores/${seller.slug}`} className={buttonVariants({ variant: "ghost" })}>
              {t.viewStore}
            </Link>
          </div>
        </section>
      </div>
    </Container>
  );
}
