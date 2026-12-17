"use client";

import Link from "next/link";
import { Bell, UserRound } from "lucide-react";
import { toPersianDigits } from "@/lib/persian";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { buttonVariants } from "@/components/ui/button";
import { useSessionState } from "./session-provider";

/** Login/register buttons for visitors, "my account" for signed-in users. */
export function AuthNav({ stacked = false }: { stacked?: boolean }) {
  const session = useSessionState();
  const wrapper = stacked ? "grid grid-cols-2 gap-3" : "flex items-center gap-2";
  const size = stacked ? "md" : "sm";

  if (session.status === "loading") {
    // Reserve the space so the header does not jump when the answer arrives.
    return <div aria-hidden="true" className={cn("h-10", stacked ? "w-full" : "w-44")} />;
  }

  if (session.status === "authenticated") {
    return (
      <div className={stacked ? "grid gap-3" : "flex items-center gap-2"}>
        <Link
          href={routes.notifications}
          className={buttonVariants({ variant: "ghost", size })}
          aria-label={session.unread > 0 ? `${fa.notifications.bellLabel}: ${toPersianDigits(session.unread)} ${fa.notifications.bellUnread}` : fa.notifications.bellLabel}
        >
          <span className="relative">
            <Bell className="size-5" aria-hidden="true" />
            {session.unread > 0 && (
              <span aria-hidden="true" className="absolute -end-2 -top-2 flex min-w-4 items-center justify-center rounded-full bg-accent-600 px-1 text-[11px] font-bold leading-4 text-white">
                {session.unread > 99 ? "+" + toPersianDigits(99) : toPersianDigits(session.unread)}
              </span>
            )}
          </span>
          {stacked && fa.notifications.title}
        </Link>
        <Link href={routes.account} className={buttonVariants({ variant: "outline", size })}>
          <UserRound className="size-4" aria-hidden="true" />
          {fa.nav.account}
        </Link>
      </div>
    );
  }

  return (
    <div className={wrapper}>
      <Link href={routes.login} className={buttonVariants({ variant: "outline", size })}>
        {fa.nav.login}
      </Link>
      <Link href={routes.register} className={buttonVariants({ variant: "accent", size })}>
        {fa.nav.register}
      </Link>
    </div>
  );
}
