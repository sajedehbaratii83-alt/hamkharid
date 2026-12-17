"use server";

import { getDb } from "@/db/client";
import { isReportReason } from "@/domain/moderation";
import { cleanText } from "@/domain/request.schema";
import { isRedirectError, logFailure, rateAllowed, requireUser, uuidFrom } from "@/lib/action-helpers";
import { fa } from "@/messages/fa";
import type { ActionState } from "@/requests/types-actions";
import { createReport } from "./queries";

const e = fa.report.errors;

export async function reportItemAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const entityType = String(form.get("entityType") ?? "");
  const entityId = uuidFrom(form, "entityId");
  const reason = String(form.get("reason") ?? "");
  const details = cleanText(form.get("details")).slice(0, 1000) || null;
  if ((entityType !== "group_purchase" && entityType !== "request") || !entityId || !isReportReason(reason)) return { error: e.invalid };

  try {
    const session = await requireUser("/");
    if (!(await rateAllowed(`report:user:${session.user.id}`, 10, 3600))) return { error: e.rateLimited };
    const result = await createReport(getDb(), { userId: session.user.id, entityType, entityId, reason, details });
    if (!result.ok) return { error: result.code === "duplicate" ? fa.report.duplicate : e.notFound };
    return { ok: true, message: fa.report.thanks };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("reports", "report", error);
    return { error: e.unavailable };
  }
}
