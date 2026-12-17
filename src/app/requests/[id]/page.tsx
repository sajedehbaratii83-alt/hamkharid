import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, MapPin, Pencil } from "lucide-react";
import { z } from "zod";
import { getCurrentSession } from "@/auth/session";
import { requestEditPolicy, sortOffers, type OfferSort } from "@/domain/request";
import { formatJalaliDate, formatNumber, formatRemaining, formatToman, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { parseOfferSort } from "@/requests/params";
import { getPayments } from "@/orders/service";
import { getPublicRequest, loadRequestPage } from "@/requests/service";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { CancelRequestForm, DemandPanel, UnselectOfferForm } from "@/components/requests/offer-actions";
import { OfferCard } from "@/components/requests/offer-card";
import { OfferComparison } from "@/components/requests/offer-comparison";
import { SellerOfferPanel } from "@/components/requests/seller-offer-panel";
import { RequestStatusChip } from "@/components/requests/status-chips";
import { ReportButton } from "@/components/reports/report-button";

export const dynamic = "force-dynamic";
const idSchema = z.string().uuid();

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return {};
  try {
    const request = await getPublicRequest(id);
    if (!request) return {};
    return {
      title: request.title,
      description: request.description.slice(0, 160) || fa.requests.listing.subtitle,
      robots: request.isDemo ? { index: false } : undefined,
    };
  } catch {
    return {};
  }
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end font-medium text-ink">{children}</dd>
    </div>
  );
}

export default async function RequestDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const offerSort = parseOfferSort((await searchParams).offers);
  const session = await getCurrentSession();
  const data = await loadRequestPage(id, session?.user.id ?? null);
  if (!data) notFound();

  const { request, viewer, isOwner, offers, myOffer, mySupportQuantity } = data;
  const now = new Date();
  const d = fa.requests.detail;
  const unit = fa.requests.units[request.unit];
  const open = request.displayStatus === "waiting_offers" || request.displayStatus === "receiving_offers";
  const remainingMs = request.expiresAt.getTime() - now.getTime();
  const loginHref = `${routes.login}?next=${encodeURIComponent(routes.request(id))}`;
  const policy = requestEditPolicy(
    { status: request.status, expiresAt: request.expiresAt, activeOfferCount: request.activeOfferCount },
    now,
  );
  const sorted = sortOffers(offers, offerSort);
  const selectedOffer = offers.find((offer) => offer.isSelected) ?? null;
  const paymentsOn = getPayments().enabled;

  let linkHost: string | null = null;
  if (request.referenceUrl) {
    try {
      linkHost = new URL(request.referenceUrl).hostname;
    } catch {
      linkHost = null;
    }
  }

  return (
    <Container className="space-y-8 py-8">
      <Breadcrumb
        items={[
          { label: fa.market.home, href: routes.home },
          { label: fa.requests.listing.title, href: routes.requests },
          { label: request.title },
        ]}
      />

      {request.isDemo && (
        <p role="note" className="rounded-control border border-dashed border-accent-600 bg-accent-50 p-3 text-accent-700">
          <strong>{fa.market.demoBadge}:</strong> {fa.market.demoNotice}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <RequestStatusChip status={request.displayStatus} />
              {request.urgency === "urgent" && <Chip tone="danger">{fa.requests.card.urgent}</Chip>}
              {isOwner && <Chip tone="info">{d.yourRequest}</Chip>}
              {open && remainingMs > 0 && (
                <Chip tone="warning" icon={Clock}>
                  {formatRemaining(remainingMs)} {fa.requests.card.remaining}
                </Chip>
              )}
            </div>
            <h1 className="text-3xl font-extrabold leading-snug text-brand-900">{request.title}</h1>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
              <span>{request.categoryName}</span>
              <span className="flex items-center gap-1">
                <MapPin className="size-4" aria-hidden="true" />
                {request.deliveryCity}
              </span>
            </p>
          </header>

          <Card className="space-y-2" aria-labelledby="req-title">
            <h2 id="req-title" className="text-lg font-extrabold text-brand-900">
              {d.requirements}
            </h2>
            <dl className="divide-y divide-line">
              <Row label={d.quantity}>
                {formatNumber(request.quantity)} {unit}
              </Row>
              {request.brand && <Row label={fa.market.detail.brand}>{request.brand}</Row>}
              {request.model && <Row label={fa.market.detail.model}>{request.model}</Row>}
              {request.targetUnitPriceToman != null && <Row label={d.target}>{formatToman(request.targetUnitPriceToman)}</Row>}
              {request.maxUnitPriceToman != null && <Row label={d.max}>{formatToman(request.maxUnitPriceToman)}</Row>}
              {request.priceNegotiable && <Row label={d.negotiable}>{d.yes}</Row>}
              {request.flexibleQuantity && <Row label={d.flexible}>{d.yes}</Row>}
              <Row label={d.method}>{fa.requests.deliveryMethods[request.deliveryMethod]}</Row>
              <Row label={d.neededWithin}>
                {fa.requests.form.upTo} {toPersianDigits(request.neededWithinDays)} {fa.requests.form.days}
              </Row>
              <Row label={d.urgency}>{fa.requests.urgency[request.urgency]}</Row>
              <Row label={d.expires}>{formatJalaliDate(request.expiresAt)}</Row>
              {request.referenceUrl && linkHost && (
                <Row label={d.link}>
                  <a href={request.referenceUrl} target="_blank" rel="nofollow noopener noreferrer ugc" className="font-bold text-brand-700 underline underline-offset-4" dir="ltr">
                    {linkHost}
                  </a>
                </Row>
              )}
            </dl>
            {request.description && (
              <div className="pt-2">
                <h3 className="font-bold">{d.description}</h3>
                <p className="whitespace-pre-line text-muted">{request.description}</p>
              </div>
            )}
            {request.notes && (
              <div className="pt-2">
                <h3 className="font-bold">{d.notes}</h3>
                <p className="whitespace-pre-line text-muted">{request.notes}</p>
              </div>
            )}
          </Card>

          <Card tone="brand" className="space-y-3" aria-labelledby="demand-title">
            <h2 id="demand-title" className="text-lg font-extrabold text-brand-900">
              {d.demandTitle}
            </h2>
            <dl className="grid grid-cols-3 gap-4">
              <div>
                <dt className="text-sm text-muted">{d.demandQty}</dt>
                <dd className="text-xl font-extrabold">
                  {formatNumber(request.demandQuantity)} {unit}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{d.buyers}</dt>
                <dd className="text-xl font-extrabold">{formatNumber(request.buyerCount)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{d.offersCount}</dt>
                <dd className="text-xl font-extrabold">{formatNumber(request.activeOfferCount)}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted">{fa.requests.notOrderNotice}</p>
          </Card>

          {isOwner ? (
            <section aria-labelledby="offers-title" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="offers-title" className="text-2xl font-extrabold text-brand-900">
                  {d.offersTitle}
                </h2>
                {sorted.length > 1 && (
                  <nav aria-label={d.sortLabel} className="flex flex-wrap gap-2">
                    {(["total_asc", "price_asc", "delivery_asc"] as OfferSort[]).map((s) => (
                      <Link
                        key={s}
                        href={`${routes.request(id)}?offers=${s}`}
                        aria-current={offerSort === s ? "true" : undefined}
                        className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${offerSort === s ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface hover:bg-brand-50"}`}
                      >
                        {d.sort[s]}
                      </Link>
                    ))}
                  </nav>
                )}
              </div>
              <p className="text-sm text-muted">{d.offersPrivate}</p>

              {selectedOffer && (
                <Card tone="brand" className="space-y-3" aria-labelledby="selected-title">
                  <h3 id="selected-title" className="text-lg font-extrabold text-brand-900">
                    {d.selectedTitle}: {selectedOffer.sellerName}
                  </h3>
                  <p className="font-bold">{d.nextStepTitle}</p>
                  <p>{paymentsOn ? d.nextStepTextPayments : d.nextStepText}</p>
                  <div className="flex flex-wrap items-start gap-3">
                    {paymentsOn && (
                      <Link href={routes.checkoutOffer(selectedOffer.id)} className={buttonVariants({ variant: "accent" })}>
                        {fa.orders.checkout.continueToPay}
                      </Link>
                    )}
                    <UnselectOfferForm requestId={id} />
                  </div>
                </Card>
              )}

              {sorted.length === 0 ? (
                <p className="rounded-card border border-dashed border-line bg-surface p-6 text-muted">{d.noOffersYet}</p>
              ) : (
                <>
                  <ul className="grid gap-5 md:grid-cols-2">
                    {sorted.map((offer) => (
                      <li key={offer.id}>
                        <OfferCard offer={offer} requestId={id} requestStatus={request.status} now={now} highlight={offer.isSelected} />
                      </li>
                    ))}
                  </ul>
                  <OfferComparison offers={sorted} />
                </>
              )}
            </section>
          ) : (
            <p className="text-sm text-muted">{d.offersPrivate}</p>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {isOwner ? (
            <Card className="space-y-3">
              <h2 className="text-lg font-extrabold text-brand-900">{d.yourRequest}</h2>
              {policy.editable && (
                <Link href={routes.requestEdit(id)} className={buttonVariants({ variant: "outline", fullWidth: true })}>
                  <Pencil className="size-4" aria-hidden="true" />
                  {d.edit}
                </Link>
              )}
              {(request.status === "open" || request.status === "offer_selected") && <CancelRequestForm requestId={id} />}
              {!open && request.status === "open" && <p className="text-sm text-muted">{d.closedNotice}</p>}
            </Card>
          ) : (
            <>
              <SellerOfferPanel
                requestId={id}
                requestStatus={request.status}
                requestIsOpen={open}
                viewer={viewer}
                myOffer={myOffer}
                loginHref={loginHref}
                now={now}
              />
              {viewer.kind !== "seller" && (
                <Card className="space-y-3">
                  <DemandPanel
                    requestId={id}
                    open={open}
                    isAuthenticated={session !== null}
                    loginHref={loginHref}
                    mine={mySupportQuantity}
                  />
                </Card>
              )}
            </>
          )}
        </aside>
      </div>
      <div className="border-t border-line pt-4">
        <ReportButton entityType="request" entityId={id} loggedIn={session !== null} returnTo={routes.request(id)} />
      </div>
    </Container>
  );
}
