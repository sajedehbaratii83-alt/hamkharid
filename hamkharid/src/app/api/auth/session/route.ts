import { NextResponse } from "next/server";
import { getCurrentSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { countUnread } from "@/notifications/queries";

export const dynamic = "force-dynamic";

/** Minimal "who am I" for the header. Never cached; exposes no phone number or roles (only the unread-notification count for the bell). */
export async function GET() {
  const session = await getCurrentSession();
  let unread = 0;
  if (session) {
    // The bell is a convenience: if counting fails the header still works.
    unread = await countUnread(getDb(), session.user.id).catch(() => 0);
  }
  return NextResponse.json(
    session ? { authenticated: true, displayName: session.user.displayName, unread } : { authenticated: false },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
