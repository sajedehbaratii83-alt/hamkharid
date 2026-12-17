import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Clock, Store, Truck } from "lucide-react";
import { z } from "zod";
import { getCurrentSession } from "@/auth/session";
import { checkInterest, effectiveStatus, nextTier, remainingToThreshold, currentTier } from "@/domain/group-buy";
import { formatJalaliDate, formatNumber, formatRemaining, formatToman, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getGroupBuy, getMyParticipation, getRelated } from "@/marketplace/service";
import { getPayments } from "@/orders/service";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Tabs } from "@/components/ui/tabs";
import { Container } from "@/components/layout/container";
import { ReportButton } from "@/components/reports/report-button";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { Gallery } from "@/components/market/gallery";
import { GroupBuyGrid } from "@/components/market/group-buy-card";
import { JoinPanel } from "@/components/market/join-panel";
import { StatusChip } from "@/components/market/status-chip";
import { TierTable } from "@/components/market/tier-table";
import { ShareButton } from "@/components/market/share-button";
import { TrackView } from "@/components/track-view";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return {};
  try {
    const item = await getGroupBuy(id);
    if (!item) return {};
    return {
      title: item.title,
      description: item.description.slice(0, 160) || fa.market.listing.subtitle,
      robots: item.isDemo ? { index: false } : undefined,
    };
  } catch {
    return {};
  }
}

export default async function GroupBuyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const item = await getGroupBuy(id);
  if (!item) notFound();

  const now = new Date();
  const session = await getCurrentSession();
  const [participation, related] = await Promise.all([
    session ? getMyParticipation(item.id, session.user.id) : Promise.resolve(null),
    getRelated(item),
  ]);

  const tier = currentTier(item.tiers, item.confirmedQuantity);
  const upcoming = nextTier(item.tiers, item.confirmedQuantity);
  const open = item.displayStatus === "active" || item.displayStatus === "threshold_reached";
  const remainingMs = item.endsAt.getTime() - now.getTime();

  // Why interest is closed (if it is). quantity is irrelevant for this check.
  const gate = checkInterest({
    displayStatus: effectiveStatus(
      {
        status: item.status,
        minTotalQuantity: item.minTotalQuantity,
        confirmedQuantity: item.confirmedQuantity,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
      },
      now,
    ),
    quantity: item.minPerBuyer,
    minPerBuyer: item.minPerBuyer,
    maxPerBuyer: item.maxPerBuyer,
    maxTotalQuantity: item.maxTotalQuantity,
    confirmedQuantity: item.confirmedQuantity,
    isOwnListing: false, // ownership is checked by the server action, which has the seller's user id
  });
  const closedReason = gate.ok ? null : fa.market.errors[gate.code];

  const delivery =
    item.deliveryDaysMin != null && item.deliveryDaysMax != null
      ? `${toPersianDigits(item.deliveryDaysMin)} ${fa.market.detail.to} ${toPersianDigits(item.deliveryDaysMax)} ${fa.market.detail.days}`
      : fa.market.detail.notSpecified;

  return (
    <Container className="space-y-8 py-8">
      <Breadcrumb
        items={[
          { label: fa.market.home, href: routes.home },
          { label: fa.market.listing.title, href: routes.groupBuys },
          { label: item.title },
        ]}
      />

      {item.isDemo && (
        <p role="note" className="rounded-control border border-dashed border-accent-600 bg-accent-50 p-3 text-accent-700">
          <strong>{fa.market.demoBadge}:</strong> {fa.market.demoNotice}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={item.displayStatus} />
              {open && remainingMs > 0 && (
                <Chip tone="warning" icon={Clock}>
                  {formatRemaining(remainingMs)} {fa.market.card.remaining}
                </Chip>
              )}
            </div>
            <h1 className="text-3xl font-extrabold leading-snug text-brand-900">{item.title}</h1>
            <p className="text-muted">
              {fa.market.detail.category} <span className="text-ink">{item.categoryName}</span>
              {" · "}
              {fa.market.detail.seller}{" "}
              <Link href={routes.store(item.sellerSlug)} className="font-bold text-brand-700 hover:underline">
                {item.sellerName}
              </Link>
            </p>
            <div>
              <p className="text-sm text-muted">{fa.market.detail.currentPrice}</p>
              <p className="text-3xl font-extrabold text-accent-600">
                {formatToman(item.currentUnitPriceToman)}{" "}
                <span className="text-base font-medium text-muted">{fa.market.detail.perUnit}</span>
              </p>
              {item.discountPercent != null && item.referencePriceToman != null && (
                <p className="text-sm text-muted">
                  {fa.market.detail.referencePrice}: <s>{formatToman(item.referencePriceToman)}</s>{" "}
                  <span className="font-bold text-brand-700">
                    {toPersianDigits(item.discountPercent)}
                    {fa.market.card.off}
                  </span>
                </p>
              )}
            </div>
          </header>

          <Gallery media={item.media} categorySlug={item.categorySlug} />

          <Card tone="brand" className="space-y-4" aria-labelledby="progress-title">
            <h2 id="progress-title" className="text-lg font-extrabold text-brand-900">
              {fa.market.detail.progressTitle}
            </h2>
            <ProgressBar value={item.confirmedQuantity} max={item.minTotalQuantity} label={fa.market.detail.progressLabel} />
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <dt className="text-sm text-muted">{fa.market.detail.confirmedQty}</dt>
                <dd className="text-xl font-extrabold">{formatNumber(item.confirmedQuantity)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{fa.market.detail.threshold}</dt>
                <dd className="text-xl font-extrabold">{formatNumber(item.minTotalQuantity)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{fa.market.detail.remainingToThreshold}</dt>
                <dd className="text-xl font-extrabold">
                  {formatNumber(remainingToThreshold(item.minTotalQuantity, item.confirmedQuantity))}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{fa.market.detail.deadline}</dt>
                <dd className="text-base font-bold">{formatJalaliDate(item.endsAt)}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted">
              {fa.market.detail.interestedQty}: {formatNumber(item.interestedQuantity)} {fa.market.card.unit}.{" "}
              {fa.market.detail.interestedHint}
            </p>
          </Card>

          <TrackView name="view_group_buy" entityType="group_purchase" entityId={item.id} />
          <Card className="space-y-3">
            <ShareButton
              groupBuyId={item.id}
              title={item.title}
              remaining={remainingToThreshold(item.minTotalQuantity, item.confirmedQuantity)}
              unitPriceToman={item.currentUnitPriceToman}
            />
          </Card>

          <Card className="space-y-3" aria-labelledby="tiers-title">
            <h2 id="tiers-title" className="text-lg font-extrabold text-brand-900">
              {fa.market.detail.tiersTitle}
            </h2>
            <TierTable tiers={item.tiers} currentMinQuantity={tier.minQuantity} />
            {upcoming && (
              <p className="text-sm text-muted">
                {fa.market.detail.nextTier}: {fa.market.detail.tierFrom} {formatNumber(upcoming.minQuantity)}{" "}
                {fa.market.card.unit} {fa.market.card.confirmed} — {formatToman(upcoming.unitPriceToman)}
              </p>
            )}
          </Card>

          <Tabs
            label={fa.market.detail.tabsLabel}
            tabs={[
              {
                id: "description",
                label: fa.market.detail.descriptionTab,
                content: (
                  <Card className="space-y-4">
                    <p className="whitespace-pre-line">{item.description || fa.market.detail.noDescription}</p>
                    {(item.specs.length > 0 || item.warrantyMonths != null || item.brand || item.model) && (
                      <div>
                        <h3 className="mb-2 font-extrabold text-brand-900">{fa.market.detail.specsTitle}</h3>
                        <dl className="divide-y divide-line">
                          {item.brand && <SpecRow label={fa.market.detail.brand} value={item.brand} />}
                          {item.model && <SpecRow label={fa.market.detail.model} value={item.model} />}
                          {item.warrantyMonths != null && (
                            <SpecRow
                              label={fa.market.detail.warranty}
                              value={`${toPersianDigits(item.warrantyMonths)} ${fa.market.detail.months}`}
                            />
                          )}
                          {item.specs.map((spec) => (
                            <SpecRow key={spec.label} label={spec.label} value={spec.value} />
                          ))}
                        </dl>
                      </div>
                    )}
                  </Card>
                ),
              },
            ]}
          />

          <Card className="space-y-3" aria-labelledby="shipping-title">
            <h2 id="shipping-title" className="flex items-center gap-2 text-lg font-extrabold text-brand-900">
              <Truck className="size-5" aria-hidden="true" />
              {fa.market.detail.shippingTitle}
            </h2>
            <dl className="divide-y divide-line">
              <SpecRow
                label={fa.market.detail.shippingFee}
                value={item.shippingFeeToman === 0 ? fa.market.card.shippingFree : formatToman(item.shippingFeeToman)}
              />
              <SpecRow label={fa.market.detail.deliveryTime} value={delivery} />
              <SpecRow label={fa.market.detail.coverage} value={item.coverage ?? fa.market.detail.notSpecified} />
            </dl>
          </Card>

          <Card tone="accent" className="space-y-2" aria-labelledby="terms-title">
            <h2 id="terms-title" className="text-lg font-extrabold text-brand-900">
              {fa.market.detail.termsTitle}
            </h2>
            <p>{fa.market.detail.termsText}</p>
            <p className="flex flex-wrap gap-4 text-sm font-bold">
              <Link href={routes.rules} className="text-brand-700 underline underline-offset-4">
                {fa.footer.rules}
              </Link>
              <Link href={routes.refundPolicy} className="text-brand-700 underline underline-offset-4">
                {fa.footer.refundPolicy}
              </Link>
            </p>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <JoinPanel
            groupBuyId={item.id}
            unitPriceToman={item.currentUnitPriceToman}
            shippingFeeToman={item.shippingFeeToman}
            minPerBuyer={item.minPerBuyer}
            maxPerBuyer={item.maxPerBuyer}
            closedReason={closedReason}
            isAuthenticated={session !== null}
            loginHref={`${routes.login}?next=${encodeURIComponent(routes.groupBuy(item.id))}`}
            participation={participation}
            checkoutHref={getPayments().enabled && closedReason === null ? routes.checkoutGroupBuy(item.id) : null}
          />

          <Card className="space-y-3" aria-labelledby="seller-title">
            <h2 id="seller-title" className="flex items-center gap-2 text-lg font-extrabold text-brand-900">
              <Store className="size-5" aria-hidden="true" />
              {fa.market.detail.sellerTitle}
            </h2>
            <p className="flex items-center gap-2 font-bold">
              {item.seller.name}
              <BadgeCheck className="size-5 text-brand-600" aria-label={fa.market.detail.verifiedSeller} />
            </p>
            <dl className="divide-y divide-line text-sm">
              {item.seller.city && <SpecRow label={fa.market.detail.city} value={item.seller.city} />}
              <SpecRow label={fa.market.detail.memberSince} value={formatJalaliDate(item.seller.memberSince)} />
            </dl>
            <Link href={routes.store(item.seller.slug)} className={buttonVariants({ variant: "outline", fullWidth: true })}>
              {fa.market.detail.viewStore}
            </Link>
          </Card>
        </aside>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-title" className="space-y-4">
          <h2 id="related-title" className="text-2xl font-extrabold text-brand-900">
            {fa.market.detail.relatedTitle}
          </h2>
          <GroupBuyGrid items={related} now={now} />
        </section>
      )}

      <div className="border-t border-line pt-4">
        <ReportButton entityType="group_purchase" entityId={item.id} loggedIn={session !== null} returnTo={routes.groupBuy(item.id)} />
      </div>
    </Container>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}
