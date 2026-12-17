import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { can } from "@/admin/permissions";
import { requireSession } from "@/auth/session";
import { notFound } from "next/navigation";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = { title: fa.admin.title, robots: { index: false, follow: false } };

/** Navigation only. Each admin page ALSO checks its own permission (layouts are not re-run on client navigation). */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await requireSession(routes.admin);
  if (!can(session.user.roles, "admin.access")) notFound();
  const roles = session.user.roles;
  const t = fa.admin.nav;
  const links = [
    { href: routes.admin, label: t.overview, show: true },
    { href: routes.adminSellers, label: t.sellers, show: can(roles, "sellers.review") },
    { href: routes.adminReports, label: t.reports, show: can(roles, "reports.handle") },
    { href: routes.adminTickets, label: t.tickets, show: can(roles, "tickets.handle") },
    { href: routes.adminAudit, label: t.audit, show: can(roles, "audit.view") },
  ].filter((l) => l.show);

  return (
    <Container className="py-8">
      <nav aria-label={fa.admin.title} className="mb-6 flex flex-wrap gap-2 border-b border-line pb-3">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="rounded-control px-4 py-2 font-bold text-brand-700 hover:bg-brand-50">
            {l.label}
          </Link>
        ))}
      </nav>
      {children}
    </Container>
  );
}
