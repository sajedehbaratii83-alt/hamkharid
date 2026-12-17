"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { cleanText } from "@/domain/request.schema";
import { isReportOutcome } from "@/domain/moderation";
import { isReviewAction, reviewNeedsReason } from "@/domain/seller-review";
import { isRedirectError, logFailure, rateAllowed, requireUser, uuidFrom } from "@/lib/action-helpers";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { reviewSeller } from "@/sellers/queries";
import { collectValues, type ActionState } from "@/requests/types-actions";
import { can, type Permission } from "./permissions";
import { resolveReport, updateTicket } from "./queries";

/** Every admin action checks the role itself: a Server Action is a public POST endpoint, hiding the button is not security. */
async function requirePermission(returnTo: string, permission: Permission) {
  const session = await requireUser(returnTo);
  if (!can(session.user.roles, permission)) notFound();
  return session;
}

const ADMIN_ACTIONS_PER_HOUR = 300;

export async function reviewSellerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const e = fa.admin.sellers.errors;
  const id = uuidFrom(form, "sellerId");
  const action = String(form.get("action") ?? "");
  const note = cleanText(form.get("note")).slice(0, 1000) || null;
  if (!id || !isReviewAction(action)) return { error: e.notFound };
  if (reviewNeedsReason(action) && !note) return { error: e.reasonRequired, values: collectValues(form) };

  try {
    const session = await requirePermission(routes.adminSellers, "sellers.review");
    if (!(await rateAllowed(`admin:user:${session.user.id}`, ADMIN_ACTIONS_PER_HOUR, 3600))) return { error: e.unavailable };
    const result = await reviewSeller(getDb(), { sellerProfileId: id, reviewerUserId: session.user.id, action, note, now: new Date() });
    if (!result.ok) {
      const map = { not_found: e.notFound, invalid_transition: e.invalidTransition, reason_required: e.reasonRequired } as const;
      return { error: map[result.code] };
    }
    revalidatePath(routes.adminSellers);
    revalidatePath(routes.admin);
    revalidatePath(routes.groupBuys);
    return { ok: true, message: fa.admin.sellers.done };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("admin", "reviewSeller", error);
    return { error: e.unavailable };
  }
}

export async function resolveReportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const e = fa.admin.reports.errors;
  const id = uuidFrom(form, "reportId");
  const outcome = String(form.get("outcome") ?? "");
  const note = cleanText(form.get("note")).slice(0, 1000) || null;
  if (!id || !isReportOutcome(outcome)) return { error: e.notFound };

  try {
    const session = await requirePermission(routes.adminReports, "reports.handle");
    if (!(await rateAllowed(`admin:user:${session.user.id}`, ADMIN_ACTIONS_PER_HOUR, 3600))) return { error: e.unavailable };
    const result = await resolveReport(getDb(), { reportId: id, reviewerUserId: session.user.id, outcome, note, now: new Date() });
    if (!result.ok) {
      const map = {
        not_found: e.notFound,
        removal_unsupported: e.removalUnsupported,
        cannot_remove: e.cannotRemove,
        item_missing: e.itemMissing,
      } as const;
      return { error: map[result.code] };
    }
    revalidatePath(routes.adminReports);
    revalidatePath(routes.admin);
    revalidatePath(routes.groupBuys);
    revalidatePath(routes.requests);
    return { ok: true, message: fa.admin.reports.done };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("admin", "resolveReport", error);
    return { error: e.unavailable };
  }
}

const TICKET_STATUSES = ["in_progress", "resolved", "closed"] as const;

export async function updateTicketAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const e = fa.admin.tickets.errors;
  const id = uuidFrom(form, "ticketId");
  const status = String(form.get("status") ?? "");
  const note = cleanText(form.get("note")).slice(0, 1000) || null;
  if (!id || !(TICKET_STATUSES as readonly string[]).includes(status)) return { error: e.invalid };
  const typed = status as (typeof TICKET_STATUSES)[number];

  try {
    const session = await requirePermission(routes.adminTickets, "tickets.handle");
    if (!(await rateAllowed(`admin:user:${session.user.id}`, ADMIN_ACTIONS_PER_HOUR, 3600))) return { error: e.unavailable };
    const result = await updateTicket(getDb(), {
      ticketId: id,
      handlerUserId: session.user.id,
      status: typed,
      note,
      statusLabel: fa.support.statuses[typed],
      now: new Date(),
    });
    if (!result.ok) return { error: e.notFound };
    revalidatePath(routes.adminTickets);
    revalidatePath(routes.admin);
    revalidatePath(routes.support);
    return { ok: true, message: fa.admin.tickets.done };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("admin", "updateTicket", error);
    return { error: e.unavailable };
  }
}
