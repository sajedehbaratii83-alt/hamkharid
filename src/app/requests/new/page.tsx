import type { Metadata } from "next";
import { requireSession } from "@/auth/session";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getCategories } from "@/marketplace/service";
import { Container } from "@/components/layout/container";
import { PageHero } from "@/components/layout/page-hero";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { RequestForm } from "@/components/requests/request-form";

export const metadata: Metadata = { title: fa.requests.form.pageTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  await requireSession(routes.newRequest);
  const categories = await getCategories();

  return (
    <Container className="space-y-6 py-8">
      <Breadcrumb
        items={[
          { label: fa.market.home, href: routes.home },
          { label: fa.requests.listing.title, href: routes.requests },
          { label: fa.requests.form.pageTitle },
        ]}
      />
      <PageHero title={fa.requests.form.heroTitle} text={fa.requests.form.heroText} illustration="hero-clipboard" />
      <RequestForm mode="create" categories={categories} cancelHref={routes.requests} />
    </Container>
  );
}
