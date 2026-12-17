"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { cleanText } from "@/domain/request.schema";
import { isRedirectError, logFailure, rateAllowed, requireUser, uuidFrom } from "@/lib/action-helpers";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { collectValues, type ActionState } from "@/requests/types-actions";
import { createTicket } from "./queries";

const e = fa.support.errors;
const CATEGORIES = ["order", "payment", "seller", "account", "other"] as const;

export async function createTicketAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const values = collectValues(form);
  const category = String(form.get("category") ?? "");
  const subject = cleanText(form.get("subject"));
  const body = cleanText(form.get("body"));
  const rawOrder = String(form.get("orderId") ?? "");
  const orderId = rawOrder === "" ? null : uuidFrom(form, "orderId");
  if (
    !(CATEGORIES as readonly string[]).includes(category) ||
    subject.length < 3 || subject.length > 120 ||
    body.length < 10 || body.length > 2000 ||
    (rawOrder !== "" && !orderId)
  ) {
    return { error: e.invalid, values };
  }

  try {
    const session = await requireUser(routes.support);
    if (!(await rateAllowed(`ticket:user:${session.user.id}`, 5, 3600))) return { error: e.rateLimited, values };
    const result = await createTicket(getDb(), { userId: session.user.id, category, subject, body, orderId, now: new Date() });
    if (!result.ok) return { error: result.code === "too_many" ? e.tooMany : e.orderInvalid, values };
    revalidatePath(routes.support);
    return { ok: true, message: fa.support.sent };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("support", "createTicket", error);
    return { error: e.unavailable, values };
  }
}
