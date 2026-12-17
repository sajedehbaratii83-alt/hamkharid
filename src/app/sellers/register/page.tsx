import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getSellerOverview } from "@/sellers/queries";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";
import { SellerRegisterForm } from "@/components/sellers/seller-register-form";

export const metadata: Metadata = { title: fa.sellerReg.title, robots: { index: false } };
export const dynamic = "force-dynamic";

const TONES: Record<string, ChipTone> = { unverified: "neutral", pending: "info", verified: "success", rejected: "danger", suspended: "danger" };

export default async function SellerRegisterPage() {
  const session = await requireSession(routes.sellerRegister);
  const t = fa.sellerReg;
  const seller = await getSellerOverview(getDb(), session.user.id);
  const canSubmit = !seller || seller.status === "unverified" || seller.status === "rejected";

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>

        {seller && (
          <Card tone={seller.status === "verified" ? "brand" : "plain"} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">{t.statusTitle}</h2>
              <Chip tone={TONES[seller.status] ?? "neutral"}>{t.statuses[seller.status]}</Chip>
            </div>
            <p>{t.statusText[seller.status]}</p>
            {(seller.status === "rejected" || seller.status === "suspended") && seller.latestNote && (
              <p className="rounded-control bg-danger-50 p-3 text-danger-700">
                <span className="font-bold">{t.reasonLabel}: </span>
                {seller.latestNote}
              </p>
            )}
            {seller.status === "verified" && (
              <Link href={routes.sellerDashboard} className={buttonVariants({ size: "sm" })}>
                {t.goDashboard}
              </Link>
            )}
            {seller.status === "suspended" && (
              <Link href={routes.support} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t.contactSupport}
              </Link>
            )}
          </Card>
        )}

        {canSubmit && (
          <>
            <p className="text-muted">{t.intro}</p>
            <p className="rounded-control bg-brand-100/60 p-3 text-sm">{t.minimalNote}</p>
            <Card>
              <SellerRegisterForm
                defaults={{ storeName: seller?.storeName, city: seller?.city ?? undefined }}
                submitLabel={seller?.status === "rejected" ? t.resubmit : t.submit}
              />
            </Card>
          </>
        )}
      </div>
    </Container>
  );
}
