import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { PenLine, SearchX, TriangleAlert } from "lucide-react";
import { getClientIp } from "@/auth/ip";
import { getCurrentSession } from "@/auth/session";
import { formatNumber } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getCategories } from "@/marketplace/service";
import type { Category } from "@/marketplace/types";
import { parseRequestListingParams, requestListingHref } from "@/requests/params";
import { getRequestsListing, getSellerForUser, type RequestListingResult } from "@/requests/service";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { Pagination } from "@/components/market/pagination";
import { RequestFilters } from "@/components/requests/request-filters";
import { RequestList } from "@/components/requests/request-card";

export const metadata: Metadata = { title: fa.requests.listing.title, description: fa.requests.listing.subtitle };
export const dynamic = "force-dynamic";

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseRequestListingParams(await searchParams);
  const ip = getClientIp(await headers());
  const session = await getCurrentSession();
  const now = new Date();

  let categories: Category[] = [];
  let listing: RequestListingResult | null = null;
  let isSeller = false;
  try {
    const [cats, result, seller] = await Promise.all([
      getCategories(),
      getRequestsListing(params, ip, session?.user.id ?? null),
      getSellerForUser(session?.user.id ?? null),
    ]);
    categories = cats;
    listing = result;
    isSeller = Boolean(seller?.verified && seller.hasSellerRole);
  } catch (error) {
    console.error("[requests] listing failed:", error instanceof Error ? error.name : "unknown");
  }

  const t = fa.requests.listing;
  return (
    <Container className="space-y-6 py-8">
      <Breadcrumb items={[{ label: fa.market.home, href: routes.home }, { label: t.title }]} />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
          <p className="max-w-2xl text-muted">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={routes.newRequest} className={buttonVariants({ size: "lg" })}>
            <PenLine className="size-5" aria-hidden="true" />
            {t.newRequest}
          </Link>
          {session && (
            <Link href={routes.myRequests} className={buttonVariants({ variant: "outline", size: "lg" })}>
              {t.myRequests}
            </Link>
          )}
        </div>
      </header>

      <RequestFilters params={params} categories={categories} />

      {listing === null ? (
        <EmptyState icon={TriangleAlert} title={t.loadError} />
      ) : listing.status === "rate_limited" ? (
        <EmptyState icon={TriangleAlert} title={t.rateLimited} />
      ) : listing.items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t.noResults}
          description={t.noResultsHint}
          action={
            <Link href={routes.newRequest} className={buttonVariants()}>
              {t.newRequest}
            </Link>
          }
        />
      ) : (
        <section aria-label={t.title} className="space-y-4">
          <p aria-live="polite" className="text-sm text-muted">
            {formatNumber(listing.total)} {t.resultsCount}
          </p>
          <RequestList items={listing.items} now={now} isSeller={isSeller} />
          <Pagination current={params.page} totalPages={listing.totalPages} hrefFor={(page) => requestListingHref(params, { page })} />
        </section>
      )}
    </Container>
  );
}
