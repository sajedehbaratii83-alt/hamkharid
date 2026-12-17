import Link from "next/link";
import { getAdminCounts } from "@/admin/queries";
import { can } from "@/admin/permissions";
import { requirePagePermission } from "@/admin/guard";
import { getDb } from "@/db/client";
import { formatNumber } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const session = await requirePagePermission(routes.admin, "admin.access");
  const counts = await getAdminCounts(getDb());
  const t = fa.admin;
  const roles = session.user.roles;
  const cards = [
    { label: t.counts.pendingSellers, value: counts.pendingSellers, href: routes.adminSellers, show: can(roles, "sellers.review") },
    { label: t.counts.openReports, value: counts.openReports, href: routes.adminReports, show: can(roles, "reports.handle") },
    { label: t.counts.openTickets, value: counts.openTickets, href: routes.adminTickets, show: can(roles, "tickets.handle") },
  ].filter((c) => c.show);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      <ul className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <li key={c.label}>
            <Link href={c.href} className="block h-full">
              <Card className="h-full text-center transition-colors hover:bg-brand-50">
                <p className="text-4xl font-extrabold text-brand-900">{formatNumber(c.value)}</p>
                <p className="mt-1 text-muted">{c.label}</p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
