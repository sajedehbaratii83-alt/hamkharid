import { formatNumber, formatToman, toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import type { OfferWithEvaluation } from "@/requests/types";

const o = fa.requests.offer;

/** Side-by-side table of the offers (owner only). */
export function OfferComparison({ offers }: { offers: OfferWithEvaluation[] }) {
  if (offers.length < 2) return null;
  const rows: { label: string; cell: (offer: OfferWithEvaluation) => string }[] = [
    { label: o.unitPrice, cell: (x) => formatToman(x.evaluation.unitPriceToman) },
    { label: o.shipping, cell: (x) => (x.shippingFeeToman === 0 ? o.free : formatToman(x.shippingFeeToman)) },
    { label: o.total, cell: (x) => formatToman(x.evaluation.totalToman) },
    { label: o.delivery, cell: (x) => `${toPersianDigits(x.deliveryDays)} ${o.businessDays}` },
    { label: o.warranty, cell: (x) => (x.warrantyMonths ? `${toPersianDigits(x.warrantyMonths)} ${o.months}` : o.none) },
    { label: o.availableQty, cell: (x) => `${formatNumber(x.availableQuantity)} ${o.unit}` },
    { label: o.minQty, cell: (x) => `${formatNumber(x.minQuantity)} ${o.unit}` },
  ];

  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-soft">
      <table className="w-full min-w-[36rem] text-start">
        <caption className="p-4 text-start text-lg font-extrabold text-brand-900">{fa.requests.detail.compareTitle}</caption>
        <thead>
          <tr className="border-y border-line bg-black/5 text-sm">
            <th scope="col" className="p-3 text-start font-bold">
              {fa.requests.detail.criteria}
            </th>
            {offers.map((offer) => (
              <th key={offer.id} scope="col" className="p-3 text-start font-bold">
                {offer.sellerName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-0">
              <th scope="row" className="p-3 text-start font-medium text-muted">
                {row.label}
              </th>
              {offers.map((offer) => (
                <td key={offer.id} className="p-3">
                  {row.cell(offer)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
