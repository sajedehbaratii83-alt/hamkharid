import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/auth/cron-auth";
import { getAuthStore } from "@/auth/server";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { purgeOldEvents } from "@/events/queries";
import { purgeOldNotifications } from "@/notifications/queries";

export const dynamic = "force-dynamic";

/** Daily cleanup of expired OTP challenges, sessions, rate-limit counters and old notifications. Safe to run repeatedly. */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), getEnv().CRON_SECRET)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const now = new Date();
  const removed = await getAuthStore().purgeExpired(now);
  const notifications = await purgeOldNotifications(getDb(), now);
  const events = await purgeOldEvents(getDb(), now);
  return NextResponse.json({ ok: true, removed, notifications, events });
}
