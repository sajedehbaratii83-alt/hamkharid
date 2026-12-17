import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ShieldCheck, Store } from "lucide-react";
import { can } from "@/admin/permissions";
import { logoutAction, logoutAllAction } from "@/auth/actions";
import { requireSession } from "@/auth/session";
import { countActiveSessions, getBuyerProfile, getBuyerSummary } from "@/buyers/queries";
import { getDb } from "@/db/client";
import { formatIranMobile } from "@/lib/phone";
import { formatNumber, toPersianDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { countUnread } from "@/notifications/queries";
import { getSellerOverview } from "@/sellers/queries";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Container } from "@/components/layout/container";
import { ProfileForm } from "@/components/account/profile-form";

export const metadata: Metadata = { title: fa.account.title, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const { user } = await requireSession(routes.account);
  const sql = getDb();
  const now = new Date();
  const t = fa.buyerDash;
  const [summary, profile, sessions, unread, seller] = await Promise.all([
    getBuyerSummary(sql, user.id, now),
    getBuyerProfile(sql, user.id),
    countActiveSessions(sql, user.id, now),
    countUnread(sql, user.id),
    getSellerOverview(sql, user.id),
  ]);

  const stats = [
    { label: t.openRequests, value: summary.openRequests, href: routes.myRequests },
    { label: t.offersWaiting, value: summary.offersWaiting, href: routes.myRequests },
    { label: t.activeOrders, value: summary.activeOrders, href: routes.myOrders },
    { label: t.groupBuysJoined, value: summary.groupBuysJoined, href: routes.myOrders },
  ];

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
          <Link href={routes.notifications} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Bell className="size-4" aria-hidden="true" />
            {fa.notifications.title}
            {unread > 0 && <Chip tone="warning">{toPersianDigits(unread)}</Chip>}
          </Link>
        </div>

        <section aria-labelledby="summary" className="space-y-3">
          <h2 id="summary" className="text-lg font-bold">
            {t.summaryTitle}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="block h-full">
                  <Card className="h-full text-center transition-colors hover:bg-brand-50">
                    <p className="text-3xl font-extrabold text-brand-900">{formatNumber(s.value)}</p>
                    <p className="mt-1 text-sm text-muted">{s.label}</p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <Link href={routes.myRequests} className={buttonVariants({ variant: "outline" })}>
              {fa.requests.my.requestsTitle}
            </Link>
            <Link href={routes.myOffers} className={buttonVariants({ variant: "outline" })}>
              {fa.requests.my.offersTitle}
            </Link>
            <Link href={routes.myOrders} className={buttonVariants({ variant: "outline" })}>
              {fa.orders.list.title}
            </Link>
            <Link href={routes.mySales} className={buttonVariants({ variant: "outline" })}>
              {fa.orders.sales.title}
            </Link>
          </div>
        </section>

        <section aria-labelledby="areas" className="space-y-3">
          <h2 id="areas" className="text-lg font-bold">
            {t.quickLinks}
          </h2>
          <div className="flex flex-wrap gap-3">
            {seller ? (
              <Link href={seller.status === "verified" ? routes.sellerDashboard : routes.sellerRegister} className={buttonVariants({ variant: "outline" })}>
                <Store className="size-4" aria-hidden="true" />
                {fa.nav.sellerPanel}
                <Chip tone={seller.status === "verified" ? "success" : "neutral"}>{fa.sellerReg.statuses[seller.status]}</Chip>
              </Link>
            ) : (
              <Link href={routes.sellerRegister} className={buttonVariants({ variant: "outline" })}>
                <Store className="size-4" aria-hidden="true" />
                {t.becomeSeller}
              </Link>
            )}
            {can(user.roles, "admin.access") && (
              <Link href={routes.admin} className={buttonVariants({ variant: "outline" })}>
                <ShieldCheck className="size-4" aria-hidden="true" />
                {fa.nav.adminPanel}
              </Link>
            )}
            <Link href={routes.support} className={buttonVariants({ variant: "ghost" })}>
              {fa.footer.support}
            </Link>
          </div>
        </section>

        <section aria-labelledby="profile" className="space-y-3">
          <h2 id="profile" className="text-lg font-bold">
            {t.profileTitle}
          </h2>
          <Card className="space-y-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted">{fa.account.phone}</dt>
                <dd className="text-lg font-bold">
                  <bdi dir="ltr">{formatIranMobile(user.phoneE164)}</bdi>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{fa.account.roles}</dt>
                <dd className="mt-1 flex flex-wrap gap-2">
                  {user.roles.map((role) => (
                    <Chip key={role} tone="success">
                      {fa.account.roleNames[role]}
                    </Chip>
                  ))}
                </dd>
              </div>
            </dl>
            <ProfileForm displayName={profile.displayName} defaultCity={profile.defaultCity} />
          </Card>
        </section>

        <section aria-labelledby="security" className="space-y-3">
          <h2 id="security" className="text-lg font-bold">
            {t.securityTitle}
          </h2>
          <Card className="space-y-4">
            <p>
              {t.activeSessions}: <strong>{formatNumber(sessions)}</strong>
            </p>
            <p className="text-sm text-muted">{t.securityHint}</p>
            <div className="flex flex-wrap gap-3">
              <form action={logoutAction}>
                <Button type="submit" variant="outline">
                  {fa.account.logout}
                </Button>
              </form>
              <form action={logoutAllAction}>
                <Button type="submit" variant="ghost">
                  {fa.account.logoutAll}
                </Button>
              </form>
            </div>
          </Card>
        </section>
      </div>
    </Container>
  );
}
