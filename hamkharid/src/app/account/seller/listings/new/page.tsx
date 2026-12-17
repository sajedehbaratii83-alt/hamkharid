import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getSellerOverview, listActiveCategories } from "@/sellers/queries";
import { getImageStorage } from "@/storage/service";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";
import { ListingForm } from "@/components/sellers/listing-form";

export const metadata: Metadata = { title: fa.listings.newTitle, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NewListingPage() {
  const session = await requireSession(routes.sellerNewListing);
  const sql = getDb();
  const seller = await getSellerOverview(sql, session.user.id);
  if (!seller || seller.status !== "verified") redirect(routes.sellerDashboard);
  const categories = await listActiveCategories(sql);

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-extrabold text-brand-900">{fa.listings.newTitle}</h1>
        <p className="text-muted">{fa.listings.newIntro}</p>
        <Card>
          <ListingForm categories={categories} imagesEnabled={getImageStorage() !== null} />
        </Card>
      </div>
    </Container>
  );
}
