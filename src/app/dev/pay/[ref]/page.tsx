import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { isProductionEnv } from "@/lib/env.schema";
import { formatToman } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { getTestProvider } from "@/orders/service";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { DevGatewayButtons } from "@/components/orders/order-actions";

export const metadata: Metadata = { title: fa.orders.dev.title, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** The fake gateway. 404 in production and whenever the test provider is not active. */
export default async function DevGatewayPage({ params }: { params: Promise<{ ref: string }> }) {
  if (isProductionEnv(getEnv())) notFound();
  const { ref } = await params;
  if (!z.string().uuid().safeParse(ref).success) notFound();
  const provider = getTestProvider();
  if (!provider) notFound();
  const tx = await provider.getTransaction(ref);
  if (!tx) notFound();

  return (
    <Container className="py-16">
      <Card className="mx-auto max-w-md space-y-4 border-dashed border-accent-600">
        <h1 className="text-2xl font-extrabold text-brand-900">{fa.orders.dev.title}</h1>
        <p className="text-muted">{fa.orders.dev.text}</p>
        <p className="text-lg">
          {fa.orders.dev.amount}: <strong>{formatToman(tx.amount_toman)}</strong>
        </p>
        {tx.status === "created" ? <DevGatewayButtons refValue={ref} /> : <p role="status">{fa.orders.dev.done}</p>}
      </Card>
    </Container>
  );
}
