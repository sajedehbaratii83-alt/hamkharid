"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { isRedirectError, logFailure, rateAllowed, requireUser, uuidFrom } from "@/lib/action-helpers";
import { routes } from "@/lib/routes";
import { markAllRead, markRead } from "./queries";

export async function markNotificationReadAction(form: FormData): Promise<void> {
  const id = uuidFrom(form, "id");
  if (!id) return;
  try {
    const session = await requireUser(routes.notifications);
    if (!(await rateAllowed(`notif:user:${session.user.id}`, 120, 600))) return;
    await markRead(getDb(), { userId: session.user.id, id, now: new Date() });
    revalidatePath(routes.notifications);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("notifications", "markRead", error);
  }
}

export async function markAllNotificationsReadAction(): Promise<void> {
  try {
    const session = await requireUser(routes.notifications);
    if (!(await rateAllowed(`notif:user:${session.user.id}`, 120, 600))) return;
    await markAllRead(getDb(), { userId: session.user.id, now: new Date() });
    revalidatePath(routes.notifications);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("notifications", "markAllRead", error);
  }
}
