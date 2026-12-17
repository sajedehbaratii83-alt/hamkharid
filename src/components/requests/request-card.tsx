import Link from "next/link";
import { ArrowLeft, Clock, MapPin, Users } from "lucide-react";
import { formatJalaliDate, formatNumber, formatRemaining, formatToman, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import type { RequestSummary } from "@/requests/types";
import { Chip } from "@/components/ui/chip";
import type { OfferDisplayStatus } from "@/domain/request";
import { OfferStatusChip, RequestStatusChip } from "./status-chips";

function myOfferChip(status: NonNullable<RequestSummary["myOfferStatus"]>): OfferDisplayStatus {
  return status === "submitted" ? "active" : status;
}

/** Public card: shows the request and only the NUMBER of offers (never their content or the buyer's identity). */
export function RequestCard({ item, now, isSeller }: { item: RequestSummary; now: Date; isSeller: boolean }) {
  const remainingMs = item.expiresAt.getTime() - now.getTime();
  const unit = fa.requests.units[item.unit];

  return (
    <article className="relative flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-5 shadow-soft focus-within:ring-2 focus-within:ring-brand-700 hover:shadow-md">
      <div className="flex flex-wrap items-center gap-2">
        <RequestStatusChip status={item.displayStatus} />
        {item.urgency === "urgent" && <Chip tone="danger">{fa.requests.card.urgent}</Chip>}
        {item.isDemo && <Chip tone="info">{fa.market.demoBadge}</Chip>}
        {remainingMs > 0 && (
          <Chip tone="warning" icon={Clock}>
            {formatRemaining(remainingMs)} {fa.requests.card.remaining}
          </Chip>
        )}
      </div>

      <h3 className="text-xl font-bold leading-snug text-ink">
        <Link href={routes.request(item.id)} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
          {item.title}
        </Link>
      </h3>
      <p className="text-sm text-muted">{item.categoryName}</p>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <dt className="text-sm text-muted">{fa.requests.card.demand}</dt>
          <dd className="font-bold">
            {formatNumber(item.demandQuantity)} {unit}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{fa.requests.card.buyers}</dt>
          <dd className="flex items-center gap-1 font-bold">
            <Users className="size-4" aria-hidden="true" />
            {formatNumber(item.buyerCount)}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{fa.requests.card.target}</dt>
          <dd className="font-bold">
            {item.targetUnitPriceToman != null ? formatToman(item.targetUnitPriceToman) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{fa.requests.card.offers}</dt>
          <dd className="font-bold">
            {item.activeOfferCount > 0 ? toPersianDigits(item.activeOfferCount) : fa.requests.card.noOffers}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-sm text-muted">
        <span className="flex items-center gap-1">
          <MapPin className="size-4" aria-hidden="true" />
          {item.deliveryCity}
        </span>
        <span>
          {fa.requests.card.expires} {formatJalaliDate(item.expiresAt)}
        </span>
      </div>

      {isSeller && item.myOfferStatus && (
        <p className="flex items-center gap-2 text-sm">
          {fa.requests.card.myOffer} <OfferStatusChip status={myOfferChip(item.myOfferStatus)} />
        </p>
      )}

      <span
        aria-hidden="true"
        className="inline-flex h-11 items-center justify-center gap-2 rounded-control bg-brand-700 px-5 font-bold text-white"
      >
        {isSeller ? fa.requests.card.makeOffer : fa.requests.card.view}
        <ArrowLeft className="size-4" />
      </span>
    </article>
  );
}

export function RequestList({ items, now, isSeller }: { items: RequestSummary[]; now: Date; isSeller: boolean }) {
  return (
    <ul className="grid gap-5 lg:grid-cols-2">
      {items.map((item) => (
        <li key={item.id}>
          <RequestCard item={item} now={now} isSeller={isSeller} />
        </li>
      ))}
    </ul>
  );
}
