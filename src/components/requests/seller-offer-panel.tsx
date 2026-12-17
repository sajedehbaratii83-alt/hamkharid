import Link from "next/link";
import { canModifyOffer, offerDisplayStatus, type RequestStatus, type Viewer } from "@/domain/request";
import { formatJalaliDate, formatToman, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import type { OfferView } from "@/requests/types";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OfferForm } from "./offer-form";
import { WithdrawOfferForm } from "./offer-actions";
import { OfferStatusChip } from "./status-chips";

const o = fa.requests.offer;

function toDefaults(offer: OfferView): Record<string, string | string[]> {
  const [first, ...extras] = offer.tiers;
  return {
    minQuantity: String(offer.minQuantity),
    availableQuantity: String(offer.availableQuantity),
    baseUnitPrice: String(first?.unitPriceToman ?? ""),
    shippingFee: String(offer.shippingFeeToman),
    deliveryDays: String(offer.deliveryDays),
    warrantyMonths: offer.warrantyMonths != null ? String(offer.warrantyMonths) : "",
    terms: offer.terms,
    tierMin: extras.map((t) => String(t.minQuantity)),
    tierPrice: extras.map((t) => String(t.unitPriceToman)),
  };
}

/** Seller-side area of the request page. Everything depends on WHO is viewing. */
export function SellerOfferPanel({
  requestId,
  requestStatus,
  requestIsOpen,
  viewer,
  myOffer,
  loginHref,
  now,
}: {
  requestId: string;
  requestStatus: RequestStatus;
  requestIsOpen: boolean;
  viewer: Viewer;
  myOffer: OfferView | null;
  loginHref: string;
  now: Date;
}) {
  if (viewer.kind === "owner") return null;

  if (viewer.kind === "guest") {
    return (
      <Card className="space-y-3">
        <h3 className="text-lg font-extrabold text-brand-900">{o.formTitle}</h3>
        <Link href={loginHref} className={buttonVariants({ variant: "outline", fullWidth: true })}>
          {o.loginToOffer}
        </Link>
      </Card>
    );
  }

  if (viewer.kind === "user" || (viewer.kind === "seller" && !viewer.verified)) {
    return (
      <Card className="space-y-3">
        <h3 className="text-lg font-extrabold text-brand-900">{o.formTitle}</h3>
        <p className="text-muted">{o.notVerified}</p>
        <Link href={routes.sellerRegister} className={buttonVariants({ variant: "outline", fullWidth: true })}>
          {o.becomeSeller}
        </Link>
      </Card>
    );
  }

  // Verified seller.
  const status = myOffer
    ? offerDisplayStatus({ status: myOffer.status, expiresAt: myOffer.expiresAt, isSelectedOffer: myOffer.isSelected }, requestStatus, now)
    : null;
  const modifiable = myOffer ? canModifyOffer({ status: myOffer.status, expiresAt: myOffer.expiresAt }, requestStatus, now) : false;
  const canWrite = requestIsOpen && (!myOffer || modifiable || myOffer.status === "withdrawn" || status === "expired");

  return (
    <Card className="space-y-4">
      <h3 className="text-lg font-extrabold text-brand-900">{myOffer ? o.yourOffer : o.formTitle}</h3>

      {myOffer && status && (
        <div className="space-y-2 rounded-control bg-brand-50 p-4">
          <div className="flex items-center justify-between gap-2">
            <OfferStatusChip status={status} />
            <span className="text-sm text-muted">
              {o.validUntil} {formatJalaliDate(myOffer.expiresAt)}
            </span>
          </div>
          <p className="font-bold">
            {o.unitPrice}: {formatToman(myOffer.tiers[0]?.unitPriceToman ?? 0)} · {o.minQty}: {toPersianDigits(myOffer.minQuantity)}
          </p>
        </div>
      )}

      {myOffer?.isSelected && (
        <div role="status" className="space-y-1 rounded-control bg-brand-100 p-4">
          <p className="font-bold text-brand-700">{o.wonTitle}</p>
          <p className="text-sm">{o.wonText}</p>
          <p className="text-sm text-muted">{o.lockedText}</p>
        </div>
      )}

      {!requestIsOpen && !myOffer?.isSelected && <p className="text-muted">{fa.requests.detail.closedNotice}</p>}

      {myOffer && modifiable && <WithdrawOfferForm requestId={requestId} />}

      {canWrite && (
        <OfferForm
          requestId={requestId}
          mode={!myOffer ? "create" : modifiable ? "edit" : "resubmit"}
          defaults={myOffer ? toDefaults(myOffer) : undefined}
        />
      )}
    </Card>
  );
}
