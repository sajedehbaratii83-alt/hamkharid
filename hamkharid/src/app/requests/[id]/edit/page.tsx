import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/auth/session";
import { requestEditPolicy } from "@/domain/request";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getCategories } from "@/marketplace/service";
import { getOwnRequestForEdit } from "@/requests/service";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/market/breadcrumb";
import { RequestForm } from "@/components/requests/request-form";

export const metadata: Metadata = { title: fa.requests.form.editTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const session = await requireSession(routes.requestEdit(id));

  const request = await getOwnRequestForEdit(id, session.user.id);
  if (!request) notFound();

  const policy = requestEditPolicy(
    { status: request.status, expiresAt: request.expiresAt, activeOfferCount: request.activeOfferCount },
    new Date(),
  );
  if (!policy.editable) notFound();

  const categories = await getCategories();
  const defaults: Record<string, string> = {
    title: request.title,
    categorySlug: request.categorySlug,
    brand: request.brand ?? "",
    model: request.model ?? "",
    referenceUrl: request.referenceUrl ?? "",
    description: request.description,
    notes: request.notes,
    quantity: String(request.quantity),
    unit: request.unit,
    flexibleQuantity: request.flexibleQuantity ? "on" : "",
    targetUnitPrice: request.targetUnitPriceToman != null ? String(request.targetUnitPriceToman) : "",
    maxUnitPrice: request.maxUnitPriceToman != null ? String(request.maxUnitPriceToman) : "",
    priceNegotiable: request.priceNegotiable ? "on" : "",
    deliveryCity: request.deliveryCity,
    deliveryMethod: request.deliveryMethod,
    neededWithinDays: String(request.neededWithinDays),
    urgency: request.urgency,
  };

  return (
    <Container className="space-y-6 py-8">
      <Breadcrumb
        items={[
          { label: fa.market.home, href: routes.home },
          { label: fa.requests.listing.title, href: routes.requests },
          { label: request.title, href: routes.request(id) },
          { label: fa.requests.form.editTitle },
        ]}
      />
      <h1 className="text-3xl font-extrabold text-brand-900">{fa.requests.form.editTitle}</h1>
      <RequestForm mode="edit" requestId={id} categories={categories} defaults={defaults} locked={policy.locked} cancelHref={routes.request(id)} />
    </Container>
  );
}
