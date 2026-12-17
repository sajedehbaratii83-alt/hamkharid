import { requirePagePermission } from "@/admin/guard";
import { getDb } from "@/db/client";
import type { ReviewAction } from "@/domain/seller-review";
import { formatJalaliDate } from "@/lib/persian";
import { formatIranMobile } from "@/lib/phone";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { listOtherSellers, listPendingSellers, type SellerReviewRow } from "@/sellers/queries";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ReviewSellerForm } from "@/components/admin/review-seller-form";

export const dynamic = "force-dynamic";

const ACTIONS_FOR: Record<string, ReviewAction[]> = {
  pending: ["approve", "reject"],
  verified: ["suspend"],
  suspended: ["reinstate"],
  rejected: [],
};

function SellerCard({ s }: { s: SellerReviewRow }) {
  const t = fa.admin.sellers;
  const rows: [string, string][] = [
    [t.legalName, s.legalName ?? t.none],
    [t.businessType, s.businessType ? fa.sellerReg.businessTypes[s.businessType as "individual" | "company"] : t.none],
    [t.license, s.licenseNumber ?? t.none],
    [t.city, s.city ?? t.none],
    [t.regions, s.serviceRegions ?? t.none],
    [t.description, s.description ?? t.none],
    [t.submittedAt, s.submittedAt ? formatJalaliDate(s.submittedAt) : t.none],
  ];
  const actions = ACTIONS_FOR[s.status] ?? [];
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold">{s.storeName}</h3>
        <Chip tone={s.status === "verified" ? "success" : s.status === "pending" ? "info" : "danger"}>{fa.sellerReg.statuses[s.status]}</Chip>
      </div>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted">{t.phone}</dt>
          <dd>
            <bdi dir="ltr">{formatIranMobile(s.phone)}</bdi>
          </dd>
        </div>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        {s.note && (
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted">{t.note}</dt>
            <dd>{s.note}</dd>
          </div>
        )}
      </dl>
      {actions.length > 0 && <ReviewSellerForm sellerId={s.id} actions={actions} />}
    </Card>
  );
}

export default async function AdminSellersPage() {
  await requirePagePermission(routes.adminSellers, "sellers.review");
  const sql = getDb();
  const [pending, others] = await Promise.all([listPendingSellers(sql), listOtherSellers(sql)]);
  const t = fa.admin.sellers;

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
      <section aria-labelledby="pending" className="space-y-3">
        <h2 id="pending" className="text-xl font-bold">
          {t.pending}
        </h2>
        {pending.length === 0 ? <p className="text-muted">{fa.admin.empty}</p> : pending.map((s) => <SellerCard key={s.id} s={s} />)}
      </section>
      <section aria-labelledby="others" className="space-y-3">
        <h2 id="others" className="text-xl font-bold">
          {t.others}
        </h2>
        {others.length === 0 ? <p className="text-muted">{fa.admin.empty}</p> : others.map((s) => <SellerCard key={s.id} s={s} />)}
      </section>
    </div>
  );
}
