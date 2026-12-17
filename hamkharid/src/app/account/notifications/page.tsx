import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { requireSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { fillTemplate, isInternalPath, isNotificationKind } from "@/domain/notification";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/notifications/actions";
import { countUnread, listNotifications } from "@/notifications/queries";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: fa.notifications.title, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireSession(routes.notifications);
  const raw = Number((await searchParams).page ?? "1");
  const page = Number.isSafeInteger(raw) && raw >= 1 && raw <= 200 ? raw : 1;
  const sql = getDb();
  const [{ items, hasMore }, unread] = await Promise.all([listNotifications(sql, { userId: session.user.id, page }), countUnread(sql, session.user.id)]);
  const t = fa.notifications;

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
          {unread > 0 && (
            <form action={markAllNotificationsReadAction}>
              <Button type="submit" variant="outline" size="sm">
                {t.markAllRead}
              </Button>
            </form>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState icon={Bell} title={t.empty} description={t.emptyHint} />
        ) : (
          <ul className="space-y-3">
            {items.map((n) => {
              if (!isNotificationKind(n.kind)) return null;
              const template = t.kinds[n.kind];
              const unreadItem = n.readAt === null;
              return (
                <li key={n.id}>
                  <Card tone={unreadItem ? "brand" : "plain"} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-bold">{template.title}</h2>
                      <div className="flex items-center gap-2 text-sm text-muted">
                        {unreadItem && <Chip tone="warning">{t.unread}</Chip>}
                        <time dateTime={n.createdAt.toISOString()}>{formatJalaliDate(n.createdAt)}</time>
                      </div>
                    </div>
                    <p>{fillTemplate(template.body, n.params)}</p>
                    <div className="flex flex-wrap gap-2">
                      {n.link && isInternalPath(n.link) && (
                        <Link href={n.link} className={buttonVariants({ variant: "outline", size: "sm" })}>
                          {t.open}
                        </Link>
                      )}
                      {unreadItem && (
                        <form action={markNotificationReadAction}>
                          <input type="hidden" name="id" value={n.id} />
                          <Button type="submit" variant="ghost" size="sm">
                            {t.markRead}
                          </Button>
                        </form>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        <nav className="flex items-center justify-between" aria-label={t.title}>
          {page > 1 ? (
            <Link href={`${routes.notifications}?page=${page - 1}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {t.newer}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted">{toPersianDigits(page)}</span>
          {hasMore ? (
            <Link href={`${routes.notifications}?page=${page + 1}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {t.older}
            </Link>
          ) : (
            <span />
          )}
        </nav>
        <p className="text-center text-sm text-muted">{t.retentionNote}</p>
      </div>
    </Container>
  );
}
