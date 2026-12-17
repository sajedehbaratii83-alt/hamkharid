import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { formatJalaliDate } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { listMyTickets, listOrdersForTicket } from "@/support/queries";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";
import { TicketForm } from "@/components/support/ticket-form";

export const metadata: Metadata = { title: fa.support.title, robots: { index: false } };
export const dynamic = "force-dynamic";

const TONES: Record<string, ChipTone> = { open: "warning", in_progress: "info", resolved: "success", closed: "neutral" };

export default async function SupportPage() {
  const session = await getCurrentSession();
  const t = fa.support;
  const sql = session ? getDb() : null;
  const [orders, tickets] =
    session && sql ? await Promise.all([listOrdersForTicket(sql, session.user.id), listMyTickets(sql, session.user.id)]) : [[], []];

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
        <p className="rounded-control bg-accent-50 p-3 text-sm text-accent-700">{t.moneyNote}</p>

        {!session ? (
          <Card className="space-y-4">
            <p>{t.loginNeeded}</p>
            <Link href={`${routes.login}?next=${encodeURIComponent(routes.support)}`} className={buttonVariants()}>
              {fa.nav.login}
            </Link>
          </Card>
        ) : (
          <>
            <Card>
              <TicketForm orders={orders} />
            </Card>
            <section aria-labelledby="mine" className="space-y-3">
              <h2 id="mine" className="text-lg font-bold">
                {t.mineTitle}
              </h2>
              {tickets.length === 0 ? (
                <p className="text-muted">{t.mineEmpty}</p>
              ) : (
                <ul className="space-y-3">
                  {tickets.map((x) => (
                    <li key={x.id}>
                      <Card className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-bold">{x.subject}</h3>
                          <Chip tone={TONES[x.status] ?? "neutral"}>{t.statuses[x.status as keyof typeof t.statuses] ?? x.status}</Chip>
                        </div>
                        <p className="text-sm text-muted">
                          {t.categories[x.category as keyof typeof t.categories] ?? x.category} · {formatJalaliDate(x.createdAt)}
                        </p>
                        {x.answer && (
                          <p className="rounded-control bg-brand-100/60 p-3">
                            <span className="font-bold">{t.answer}: </span>
                            {x.answer}
                          </p>
                        )}
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </Container>
  );
}
