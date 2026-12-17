import { requirePagePermission } from "@/admin/guard";
import { listTickets } from "@/admin/queries";
import { getDb } from "@/db/client";
import { formatJalaliDate } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { Card } from "@/components/ui/card";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { TicketForm } from "@/components/admin/ticket-form";

export const dynamic = "force-dynamic";

const TONES: Record<string, ChipTone> = { open: "warning", in_progress: "info", resolved: "success", closed: "neutral" };

export default async function AdminTicketsPage() {
  await requirePagePermission(routes.adminTickets, "tickets.handle");
  const tickets = await listTickets(getDb(), { openOnly: true });
  const t = fa.admin.tickets;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
      <p className="rounded-control bg-accent-50 p-3 text-sm text-accent-700">{t.moneyNote}</p>
      {tickets.length === 0 ? (
        <p className="text-muted">{fa.admin.empty}</p>
      ) : (
        <ul className="space-y-4">
          {tickets.map((x) => (
            <li key={x.id}>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold">{x.subject}</h2>
                  <Chip tone={TONES[x.status] ?? "neutral"}>{fa.support.statuses[x.status as keyof typeof fa.support.statuses] ?? x.status}</Chip>
                </div>
                <p className="text-sm text-muted">
                  {t.user}: <bdi dir="ltr">{x.userLabel}</bdi> · {t.category}: {fa.support.categories[x.category as keyof typeof fa.support.categories] ?? x.category} ·{" "}
                  {formatJalaliDate(x.createdAt)}
                  {x.orderCode && (
                    <>
                      {" · "}
                      {t.order}: <bdi dir="ltr">{x.orderCode}</bdi>
                    </>
                  )}
                </p>
                <p className="whitespace-pre-wrap">{x.body}</p>
                <TicketForm ticketId={x.id} status={x.status} note={x.resolutionNote} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
