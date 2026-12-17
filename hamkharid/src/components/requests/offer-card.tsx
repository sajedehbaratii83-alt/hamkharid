import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { offerDisplayStatus, type RequestStatus } from "@/domain/request";
import { formatJalaliDate, formatNumber, formatToman, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import type { OfferWithEvaluation } from "@/requests/types";
import { Card } from "@/components/ui/card";
import { OfferStatusChip } from "./status-chips";
import { SelectOfferForm } from "./offer-actions";

const o = fa.requests.offer;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

/** One offer, as seen by the request OWNER. */
export function OfferCard({
  offer,
  requestId,
  requestStatus,
  now,
  highlight,
}: {
  offer: OfferWithEvaluation;
  requestId: string;
  requestStatus: RequestStatus;
  now: Date;
  highlight: boolean;
}) {
  const e = offer.evaluation;
  const status = offerDisplayStatus(
    { status: offer.status, expiresAt: offer.expiresAt, isSelectedOffer: offer.isSelected },
    requestStatus,
    now,
  );
  const canSelect = status === "active";

  return (
    <Card className={highlight ? "space-y-4 border-brand-700 ring-2 ring-brand-700" : "space-y-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-extrabold text-brand-900">
          <Link href={routes.store(offer.sellerSlug)} className="hover:underline">
            {offer.sellerName}
          </Link>
          <BadgeCheck className="size-5 text-brand-600" aria-label={fa.market.detail.verifiedSeller} />
        </h3>
        <OfferStatusChip status={status} />
      </div>

      <div className="rounded-control bg-brand-50 p-4 text-center">
        <p className="text-sm text-muted">{o.unitPrice}</p>
        <p className="text-2xl font-extrabold text-brand-700">{formatToman(e.unitPriceToman)}</p>
        <p className="mt-1 text-sm text-muted">
          {o.total} {o.forQuantity} {formatNumber(e.quantityUsed)} {o.unit}:{" "}
          <span className="font-bold text-ink">{formatToman(e.totalToman)}</span>
        </p>
      </div>

      {e.issues.map((issue) => (
        <p key={issue} role="note" className="rounded-control bg-accent-50 p-3 text-sm text-accent-700">
          {o.issues[issue]}
        </p>
      ))}

      <dl className="divide-y divide-line text-sm">
        <Fact label={o.availableQty} value={`${formatNumber(offer.availableQuantity)} ${o.unit}`} />
        <Fact label={o.minQty} value={`${formatNumber(offer.minQuantity)} ${o.unit}`} />
        <Fact label={o.shipping} value={offer.shippingFeeToman === 0 ? o.free : formatToman(offer.shippingFeeToman)} />
        <Fact label={o.delivery} value={`${toPersianDigits(offer.deliveryDays)} ${o.businessDays}`} />
        <Fact label={o.warranty} value={offer.warrantyMonths ? `${toPersianDigits(offer.warrantyMonths)} ${o.months}` : o.none} />
        <Fact label={o.validUntil} value={formatJalaliDate(offer.expiresAt)} />
      </dl>

      {offer.tiers.length > 1 && (
        <details className="rounded-control border border-line p-3">
          <summary className="cursor-pointer font-bold">{o.tiers}</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {offer.tiers.map((t) => (
              <li key={t.minQuantity} className="flex justify-between gap-3">
                <span>
                  {o.tierFrom} {formatNumber(t.minQuantity)} {o.unit}
                </span>
                <span className="font-bold">{formatToman(t.unitPriceToman)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {offer.terms && (
        <div>
          <p className="font-bold">{o.terms}</p>
          <p className="whitespace-pre-line text-sm text-muted">{offer.terms}</p>
        </div>
      )}

      {offer.isSelected ? (
        <p role="status" className="rounded-control bg-brand-100 p-3 text-center font-bold text-brand-700">
          {o.selected}
        </p>
      ) : (
        canSelect && (
          <SelectOfferForm requestId={requestId} offerId={offer.id} version={offer.version} disabled={!e.eligible} />
        )
      )}
    </Card>
  );
}
