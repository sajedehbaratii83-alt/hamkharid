import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { formatJalaliDate, formatNumber } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getStoreWithGroupBuys } from "@/marketplace/service";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { GroupBuyGrid } from "@/components/market/group-buy-card";
import { Pagination } from "@/components/market/pagination";

export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

async function load(slug: string, pageText: string | undefined) {
  if (slug.length > 80 || !SLUG.test(slug)) return null;
  const page = Math.min(200, Math.max(1, /^\d{1,6}$/.test(pageText ?? "") ? Number(pageText) : 1));
  const data = await getStoreWithGroupBuys(slug, page);
  return data ? { ...data, page } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  if (slug.length > 80 || !SLUG.test(slug)) return {};
  try {
    const data = await getStoreWithGroupBuys(slug, 1);
    return data ? { title: data.store.name, description: data.store.description?.slice(0, 160) } : {};
  } catch {
    return {};
  }
}

export default async function StorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const rawPage = (await searchParams).page;
  const data = await load(slug, Array.isArray(rawPage) ? rawPage[0] : rawPage);
  if (!data) notFound();

  const { store, items, total, totalPages, page } = data;
  const now = new Date();

  return (
    <Container className="space-y-8 py-8">
      <Breadcrumb
        items={[{ label: fa.market.home, href: routes.home }, { label: fa.market.store.crumb }, { label: store.name }]}
      />

      <Card className="space-y-3">
        <h1 className="flex items-center gap-2 text-3xl font-extrabold text-brand-900">
          {store.name}
          <BadgeCheck className="size-7 text-brand-600" aria-label={fa.market.detail.verifiedSeller} />
        </h1>
        <p className="text-muted">
          {store.city ? `${store.city} · ` : ""}
          {fa.market.detail.memberSince} {formatJalaliDate(store.memberSince)}
        </p>
        {store.description && (
          <div>
            <h2 className="font-extrabold">{fa.market.store.about}</h2>
            <p className="whitespace-pre-line">{store.description}</p>
          </div>
        )}
      </Card>

      <section aria-labelledby="store-gb-title" className="space-y-4">
        <h2 id="store-gb-title" className="text-2xl font-extrabold text-brand-900">
          {fa.market.store.groupBuys}
          {total > 0 && <span className="text-base font-medium text-muted"> ({formatNumber(total)})</span>}
        </h2>
        {items.length === 0 ? (
          <p className="text-muted">{fa.market.store.noActive}</p>
        ) : (
          <>
            <GroupBuyGrid items={items} now={now} />
            <Pagination
              current={page}
              totalPages={totalPages}
              hrefFor={(p) => (p > 1 ? `${routes.store(store.slug)}?page=${p}` : routes.store(store.slug))}
            />
          </>
        )}
      </section>
    </Container>
  );
}
