import Link from "next/link";
import { requirePagePermission } from "@/admin/guard";
import { listOpenReports } from "@/admin/queries";
import { getDb } from "@/db/client";
import { formatJalaliDate } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ResolveReportForm } from "@/components/admin/resolve-report-form";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  await requirePagePermission(routes.adminReports, "reports.handle");
  const reports = await listOpenReports(getDb());
  const t = fa.admin.reports;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
      <p className="rounded-control bg-accent-50 p-3 text-sm text-accent-700">{t.removeNote}</p>
      {reports.length === 0 ? (
        <p className="text-muted">{fa.admin.empty}</p>
      ) : (
        <ul className="space-y-4">
          {reports.map((r) => (
            <li key={r.id}>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold">{r.entityTitle ?? t.errors.itemMissing}</h2>
                  <div className="flex flex-wrap gap-2">
                    <Chip>{t.entityTypes[r.entityType]}</Chip>
                    <Chip tone="warning">{fa.report.reasons[r.reason as keyof typeof fa.report.reasons] ?? r.reason}</Chip>
                  </div>
                </div>
                <p className="text-sm text-muted">{formatJalaliDate(r.createdAt)}</p>
                {r.details && (
                  <p>
                    <span className="font-bold">{t.details}: </span>
                    {r.details}
                  </p>
                )}
                {r.entityType === "group_purchase" && r.entityTitle && (
                  <Link href={routes.groupBuy(r.entityId)} className="text-sm text-brand-700 underline">
                    {t.item}
                  </Link>
                )}
                {r.entityType === "request" && r.entityTitle && (
                  <Link href={routes.request(r.entityId)} className="text-sm text-brand-700 underline">
                    {t.item}
                  </Link>
                )}
                <ResolveReportForm reportId={r.id} entityType={r.entityType} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
