import type { Metadata } from "next";
import { headers } from "next/headers";
import { SearchX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { getClientIp } from "@/auth/ip";
import { formatNumber } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { listingHref, parseListingParams } from "@/marketplace/params";
import { getCategories, getListing, type ListingResult } from "@/marketplace/service";
import type { Category } from "@/marketplace/types";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { GroupBuyGrid } from "@/components/market/group-buy-card";
import { ListingFilters } from "@/components/market/listing-filters";
import { Pagination } from "@/components/market/pagination";

export const metadata: Metadata = {
  title: fa.market.listing.title,
  description: fa.market.listing.subtitle,
};

// Depends on the URL and live data: always rendered per request.
export const dynamic = "force-dynamic";

export default async function GroupBuysPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseListingParams(await searchParams);
  const ip = getClientIp(await headers());
  const now = new Date();

  let categories: Category[] = [];
  let listing: ListingResult | null = null;
  try {
    [categories, listing] = await Promise.all([getCategories(), getListing(params, ip)]);
  } catch (error) {
    console.error("[market] listing failed:", error instanceof Error ? error.name : "unknown");
  }

  return (
    <Container className="space-y-6 py-8">
      <Breadcrumb items={[{ label: fa.market.home, href: routes.home }, { label: fa.market.listing.title }]} />

      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold text-brand-900">{fa.market.listing.title}</h1>
        <p className="text-muted">{fa.market.listing.subtitle}</p>
      </header>

      <ListingFilters params={params} categories={categories} />

      {listing === null ? (
        <EmptyState icon={TriangleAlert} title={fa.market.listing.loadError} />
      ) : listing.status === "rate_limited" ? (
        <EmptyState icon={TriangleAlert} title={fa.market.listing.rateLimited} />
      ) : listing.items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={fa.market.listing.noResults}
          description={fa.market.listing.noResultsHint}
          action={
            <Link href={routes.newRequest} className={buttonVariants()}>
              {fa.home.ctaRequest}
            </Link>
          }
        />
      ) : (
        <section aria-label={fa.market.listing.title} className="space-y-4">
          <p aria-live="polite" className="text-sm text-muted">
            {formatNumber(listing.total)} {fa.market.listing.resultsCount}
          </p>
          <GroupBuyGrid items={listing.items} now={now} />
          <Pagination
            current={params.page}
            totalPages={listing.totalPages}
            hrefFor={(page) => listingHref(params, { page })}
          />
        </section>
      )}
    </Container>
  );
}
