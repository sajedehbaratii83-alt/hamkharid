import Link from "next/link";
import { ArrowLeft, Clock, Truck } from "lucide-react";
import { formatJalaliDate, formatNumber, formatRemaining, formatToman, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import type { GroupBuySummary } from "@/marketplace/types";
import { Chip } from "@/components/ui/chip";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ProductImage } from "./product-image";
import { StatusChip } from "./status-chip";

/** Card used on the home page, the listing, related items and storefronts. Server component. */
export function GroupBuyCard({ item, now }: { item: GroupBuySummary; now: Date }) {
  const open = item.displayStatus === "active" || item.displayStatus === "threshold_reached";
  const remainingMs = item.endsAt.getTime() - now.getTime();

  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-soft transition-shadow focus-within:ring-2 focus-within:ring-brand-700 hover:shadow-md">
      <div className="relative bg-gradient-to-b from-brand-50/70 to-surface">
        <ProductImage
          url={item.imageUrl}
          alt={item.imageAlt}
          categorySlug={item.categorySlug}
          className="aspect-[16/10] w-full p-4 sm:aspect-[4/3]"
        />
        <div className="absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
          <StatusChip status={item.displayStatus} />
          {open && remainingMs > 0 && (
            <Chip tone="warning" icon={Clock}>
              {formatRemaining(remainingMs)} {fa.market.card.remaining}
            </Chip>
          )}
        </div>
        {item.isDemo && (
          <span className="absolute bottom-2 start-3 rounded-full bg-surface/90 px-2.5 py-0.5 text-xs font-medium text-info-700 shadow-sm">
            {fa.market.demoBadge}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className="text-lg font-bold leading-snug text-ink">
          <Link
            href={routes.groupBuy(item.id)}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {item.title}
          </Link>
        </h3>

        <div>
          <p className="text-xl font-extrabold text-accent-600">{formatToman(item.currentUnitPriceToman)}</p>
          {item.discountPercent != null && item.referencePriceToman != null && (
            <p className="text-sm text-muted">
              <s>{formatToman(item.referencePriceToman)}</s>{" "}
              <span className="font-bold text-brand-700">
                {toPersianDigits(item.discountPercent)}
                {fa.market.card.off}
              </span>
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <ProgressBar
            value={item.confirmedQuantity}
            max={item.minTotalQuantity}
            label={fa.market.detail.progressLabel}
          />
          <p className="text-sm text-ink">
            {formatNumber(item.confirmedQuantity)} {fa.market.card.of} {formatNumber(item.minTotalQuantity)}{" "}
            {fa.market.card.unit} {fa.market.card.confirmed}
          </p>
        </div>

        <p className="mt-auto flex items-center gap-2 text-sm text-muted">
          <Truck className="size-4" aria-hidden="true" />
          {fa.market.card.shipping}{" "}
          <span className="font-bold text-ink">
            {item.shippingFeeToman === 0 ? fa.market.card.shippingFree : formatToman(item.shippingFeeToman)}
          </span>
        </p>
        {open && (
          <p className="text-sm text-muted">
            {fa.market.card.ends} {formatJalaliDate(item.endsAt)}
          </p>
        )}

        <span
          aria-hidden="true"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-control bg-accent-600 px-5 font-bold text-white"
        >
          {fa.market.card.view}
          <ArrowLeft className="size-4" />
        </span>
      </div>
    </article>
  );
}

export function GroupBuyGrid({ items, now }: { items: GroupBuySummary[]; now: Date }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => (
        <li key={item.id}>
          <GroupBuyCard item={item} now={now} />
        </li>
      ))}
    </ul>
  );
}
