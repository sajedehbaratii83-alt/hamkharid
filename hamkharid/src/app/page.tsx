import Link from "next/link";
import { Suspense } from "react";
import { ArrowDown, ArrowLeft, ClipboardList, Scale, ShoppingCart, Store, Users, PenLine } from "lucide-react";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { toPersianDigits } from "@/lib/persian";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { CategoryPills } from "@/components/market/category-pills";
import { GroupBuyGrid } from "@/components/market/group-buy-card";
import { SearchBar } from "@/components/market/search-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { getCategories, getFeatured } from "@/marketplace/service";
import type { Category, GroupBuySummary } from "@/marketplace/types";

const flowSteps = [
  { icon: ClipboardList, title: fa.home.flow.buyer, hint: fa.home.flow.buyerHint },
  { icon: Store, title: fa.home.flow.sellers, hint: fa.home.flow.sellersHint },
  { icon: ShoppingCart, title: fa.home.flow.order, hint: fa.home.flow.orderHint },
];

const howIcons = [Users, Scale, ShoppingCart];

// Shows live data (group buys, categories): rendered per request, never at build time.
export const dynamic = "force-dynamic";

async function MarketSections() {
  let categories: Category[] = [];
  let featured: GroupBuySummary[] | null = null;
  try {
    [categories, featured] = await Promise.all([getCategories(), getFeatured(4)]);
  } catch (error) {
    console.error("[market] home data failed:", error instanceof Error ? error.name : "unknown");
  }
  const now = new Date();

  return (
    <>
      <section aria-labelledby="search-title" className="pb-8">
        <Container className="space-y-4">
          <h2 id="search-title" className="sr-only">
            {fa.market.homePage.searchTitle}
          </h2>
          <SearchBar categories={categories} />
          {categories.length > 0 && <CategoryPills categories={categories} active={null} />}
        </Container>
      </section>

      <section aria-labelledby="featured-title" className="py-8">
        <Container className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 id="featured-title" className="text-2xl font-extrabold text-brand-900">
              {fa.market.homePage.featuredTitle}
            </h2>
            <Link href={routes.groupBuys} className="font-bold text-brand-700 hover:underline">
              {fa.market.homePage.viewAll}
            </Link>
          </div>
          {featured === null ? (
            <p role="alert" className="text-danger-700">
              {fa.market.listing.loadError}
            </p>
          ) : featured.length === 0 ? (
            <Card tone="brand" className="space-y-1">
              <p className="font-bold">{fa.market.homePage.noFeatured}</p>
              <p className="text-muted">{fa.market.homePage.noFeaturedHint}</p>
            </Card>
          ) : (
            <GroupBuyGrid items={featured} now={now} />
          )}
        </Container>
      </section>

      <section aria-labelledby="cant-find-title" className="py-4">
        <Container>
          <Card tone="brand" className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
            <div className="max-w-xl space-y-1">
              <h2 id="cant-find-title" className="text-xl font-extrabold text-brand-900">
                {fa.market.homePage.cantFindTitle}
              </h2>
              <p className="text-muted">{fa.market.homePage.cantFindText}</p>
            </div>
            <Link href={routes.newRequest} className={buttonVariants({ size: "lg" })}>
              <PenLine className="size-5" aria-hidden="true" />
              {fa.market.homePage.cantFindCta}
            </Link>
          </Card>
        </Container>
      </section>
    </>
  );
}

function MarketSectionsFallback() {
  return (
    <Container className="space-y-4 py-8" aria-hidden="true">
      <Skeleton className="h-16" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-72" />
        ))}
      </div>
    </Container>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -start-24 top-0 size-96 rounded-full bg-brand-100 opacity-70 blur-3xl"
        />
        <Container className="relative grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-20">
          <div className="space-y-6">
            <h1 className="max-w-xl text-3xl font-extrabold leading-snug text-brand-900 sm:text-4xl lg:text-5xl lg:leading-snug">
              {fa.home.heroTitle}
            </h1>
            <p className="max-w-lg text-lg text-muted">{fa.home.heroText}</p>
            <div className="flex flex-wrap gap-3">
              <Link href={routes.newRequest} className={buttonVariants({ size: "lg" })}>
                <PenLine className="size-5" aria-hidden="true" />
                {fa.home.ctaRequest}
              </Link>
              <Link href={routes.groupBuys} className={buttonVariants({ variant: "outline", size: "lg" })}>
                <Users className="size-5" aria-hidden="true" />
                {fa.home.ctaGroupBuys}
              </Link>
            </div>
          </div>

          <Card className="mx-auto w-full max-w-md space-y-3">
            <h2 className="text-lg font-bold text-brand-900">{fa.home.flow.title}</h2>
            <ol className="space-y-3">
              {flowSteps.map((step, index) => (
                <li key={step.title}>
                  <div className="flex items-center gap-4 rounded-control bg-brand-50 p-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-brand-700">
                      <step.icon className="size-6" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-bold text-ink">{step.title}</p>
                      <p className="text-sm text-muted">{step.hint}</p>
                    </div>
                  </div>
                  {index < flowSteps.length - 1 && (
                    <ArrowDown className="mx-auto my-1 size-5 text-brand-600" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ol>
          </Card>
        </Container>
      </section>

      <Suspense fallback={<MarketSectionsFallback />}>
        <MarketSections />
      </Suspense>

      <section aria-labelledby="how-title" className="py-12">
        <Container className="space-y-8">
          <h2 id="how-title" className="text-center text-2xl font-extrabold text-brand-900">
            {fa.home.howTitle}
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {fa.home.steps.map((step, index) => {
              const Icon = howIcons[index] ?? Users;
              return (
                <li key={step.title}>
                  <Card className="flex h-full items-start gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                      <Icon className="size-6" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-bold text-ink">
                        <span className="text-accent-600">{toPersianDigits(index + 1)}. </span>
                        {step.title}
                      </h3>
                      <p className="mt-1 text-muted">{step.text}</p>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
        </Container>
      </section>

      <section aria-labelledby="seller-title">
        <Container>
          <div className="flex flex-col items-start justify-between gap-6 rounded-card bg-brand-900 p-8 text-white md:flex-row md:items-center">
            <div className="max-w-xl space-y-2">
              <h2 id="seller-title" className="text-2xl font-extrabold">
                {fa.home.sellerTitle}
              </h2>
              <p className="text-white/90">{fa.home.sellerText}</p>
            </div>
            <Link
              href={routes.sellerRegister}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-control border border-white/60 px-7 font-bold text-white hover:bg-white/10"
            >
              {fa.home.sellerCta}
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
          </div>
        </Container>
      </section>
    </>
  );
}
