import Link from "next/link";
import { Suspense } from "react";
import { ArrowDown, ArrowLeft, ClipboardList, Scale, ShoppingCart, Store, Users, PenLine } from "lucide-react";
import { Illustration } from "@/components/ui/illustration";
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
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 via-cream to-cream">
        <div aria-hidden="true" className="pointer-events-none absolute -start-24 top-0 size-96 rounded-full bg-brand-100 opacity-80 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -end-20 top-40 size-72 rounded-full bg-accent-100 opacity-60 blur-3xl" />
        <Container className="relative grid items-center gap-6 py-6 lg:gap-8 lg:grid-cols-[1.25fr_0.75fr_1.1fr] lg:py-16">
          <div className="space-y-4 lg:space-y-6">
            <p className="inline-flex flex-wrap items-center gap-2 rounded-full border border-brand-200 bg-surface px-4 py-1.5 text-sm font-medium text-brand-700 shadow-soft">
              <span aria-hidden="true" className="size-2 rounded-full bg-accent-500" />
              {fa.launch.note}
              <span className="text-muted">· {fa.launch.noteHint}</span>
            </p>
            <h1 className="max-w-xl text-2xl font-extrabold leading-snug text-brand-900 sm:text-4xl lg:text-[2.75rem] lg:leading-snug">
              {fa.home.heroTitle}
            </h1>
            <p className="max-w-lg text-base text-muted sm:text-lg">{fa.home.heroText}</p>
            <div className="grid gap-3 sm:flex sm:flex-wrap">
              <Link href={routes.newRequest} className={buttonVariants()}>
                <PenLine className="size-5" aria-hidden="true" />
                {fa.home.ctaRequest}
              </Link>
              <Link href={routes.groupBuys} className={buttonVariants({ variant: "outline" })}>
                <Users className="size-5" aria-hidden="true" />
                {fa.home.ctaGroupBuys}
              </Link>
            </div>
          </div>

          <ol aria-label={fa.home.flow.title} className="grid w-full grid-cols-2 gap-2 lg:mx-auto lg:block lg:max-w-xs lg:space-y-1">
            {flowSteps.map((step, index) => (
              <li key={step.title}>
                <div className="flex h-full flex-col items-center gap-2 rounded-control border border-line bg-surface p-3 text-center shadow-soft lg:flex-row lg:gap-3 lg:text-start">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-bold text-ink">{step.title}</p>
                    <p className="text-sm text-muted">{step.hint}</p>
                  </div>
                </div>
                {index < flowSteps.length - 1 && <ArrowDown className="mx-auto my-1 hidden size-4 text-brand-600 lg:block" aria-hidden="true" />}
              </li>
            ))}
          </ol>

          <Illustration name="hero-laptop" priority className="mx-auto hidden w-full max-w-md sm:block" />
        </Container>
      </section>

      <Suspense fallback={<MarketSectionsFallback />}>
        <MarketSections />
      </Suspense>

      <section aria-labelledby="how-title" className="py-8 lg:py-12">
        <Container className="space-y-5 lg:space-y-8">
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
          <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-card bg-brand-900 p-5 text-white lg:p-8 md:flex-row md:items-center">
            <Illustration name="seller-store" className="pointer-events-none absolute -start-4 bottom-0 hidden h-full w-auto opacity-90 lg:block" />
            <div className="relative max-w-xl space-y-2">
              <h2 id="seller-title" className="text-2xl font-extrabold">
                {fa.home.sellerTitle}
              </h2>
              <p className="text-white/90">{fa.home.sellerText}</p>
            </div>
            <Link
              href={routes.sellerRegister}
              className="relative inline-flex h-12 items-center justify-center gap-2 rounded-control border border-white/60 px-7 font-bold text-white hover:bg-surface/10"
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
