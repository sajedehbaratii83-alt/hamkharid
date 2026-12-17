import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { requireSession } from "@/auth/session";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getCategories } from "@/marketplace/service";
import { Container } from "@/components/layout/container";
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
      <header className="flex items-start gap-4">
        <span className="hidden size-14 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 sm:flex">
          <ClipboardList className="size-7" aria-hidden="true" />
        </span>
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold text-brand-900">{fa.requests.form.heroTitle}</h1>
          <p className="max-w-2xl text-muted">{fa.requests.form.heroText}</p>
        </div>
      </header>
      <RequestForm mode="create" categories={categories} cancelHref={routes.requests} />
    </Container>
  );
}
