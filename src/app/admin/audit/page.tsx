import Link from "next/link";
import { requirePagePermission } from "@/admin/guard";
import { listAudit } from "@/admin/queries";
import { getDb } from "@/db/client";
import { formatJalaliDate } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  await requirePagePermission(routes.adminAudit, "audit.view");
  const raw = (await searchParams).before ?? "";
  const before = /^\d{1,18}$/.test(raw) ? raw : null; // digits only: it is cast to bigint in SQL
  const { items, hasMore } = await listAudit(getDb(), { before });
  const t = fa.admin.audit;
  const last = items[items.length - 1];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full text-start text-sm">
          <thead className="bg-black/5">
            <tr>
              <th className="p-3 text-start">{t.time}</th>
              <th className="p-3 text-start">{t.actor}</th>
              <th className="p-3 text-start">{t.action}</th>
              <th className="p-3 text-start">{t.entity}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-t border-line">
                <td className="p-3 whitespace-nowrap">{formatJalaliDate(a.occurredAt)}</td>
                <td className="p-3">{a.actorLabel ?? t.system}</td>
                <td className="p-3">
                  <bdi dir="ltr">{a.action}</bdi>
                </td>
                <td className="p-3">
                  <bdi dir="ltr">
                    {a.entityType ?? ""} {a.entityId ? a.entityId.slice(0, 8) : ""}
                  </bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between">
        {before ? (
          <Link href={routes.adminAudit} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t.newer}
          </Link>
        ) : (
          <span />
        )}
        {hasMore && last && (
          <Link href={`${routes.adminAudit}?before=${last.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t.older}
          </Link>
        )}
      </div>
    </div>
  );
}
