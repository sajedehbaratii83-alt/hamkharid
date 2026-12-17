import { formatNumber, formatToman } from "@/lib/persian";
import { fa } from "@/messages/fa";
import type { PriceTier } from "@/domain/group-buy";
import { Chip } from "@/components/ui/chip";

/** Price ladder. Highlights the tier that applies to the current CONFIRMED quantity. */
export function TierTable({ tiers, currentMinQuantity }: { tiers: PriceTier[]; currentMinQuantity: number }) {
  const sorted = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-72 text-start">
        <caption className="sr-only">{fa.market.detail.tiersTitle}</caption>
        <thead>
          <tr className="border-b border-line text-sm text-muted">
            <th scope="col" className="py-2 text-start font-medium">
              {fa.market.detail.tierQuantity}
            </th>
            <th scope="col" className="py-2 text-start font-medium">
              {fa.market.detail.tierPrice}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((tier, index) => {
            const next = sorted[index + 1];
            const isCurrent = tier.minQuantity === currentMinQuantity;
            return (
              <tr key={tier.minQuantity} className={isCurrent ? "bg-brand-100/60" : undefined}>
                <td className="py-3 pe-2 ps-2">
                  {fa.market.detail.tierFrom} {formatNumber(tier.minQuantity)}
                  {next ? ` ${fa.market.detail.to} ${formatNumber(next.minQuantity - 1)}` : ""} {fa.market.card.unit}
                </td>
                <td className="py-3 pe-2 font-bold">
                  {formatToman(tier.unitPriceToman)}{" "}
                  {isCurrent && <Chip tone="success">{fa.market.detail.tierCurrent}</Chip>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
