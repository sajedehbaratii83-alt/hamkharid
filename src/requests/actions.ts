"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createPgAuditSink, createPgRateLimiter } from "@/auth/pg-store";
import { getCurrentSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { checkSupport, MAX_OPEN_REQUESTS_PER_USER, type SelectRefusal } from "@/domain/request";
import { parseOfferForm, parseRequestForm } from "@/domain/request.schema";
import { normalizeDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import {
  cancelRequest,
  createRequest,
  getRequestDetail,
  getSellerIdentity,
  selectOffer,
  submitOffer,
  unselectOffer,
  updateRequest,
  upsertSupport,
  withdrawOffer,
  withdrawSupport,
} from "./queries";
import { includeDemoData } from "@/marketplace/service";
import { getOfferSeller, getRequestOwner, getSelectedOfferSeller, notifyBestEffort } from "@/notifications/queries";
import { collectValues, type ActionState } from "./types-actions";

const e = fa.requests.errors;

function logFailure(where: string, error: unknown) {
  // Only the error TYPE is logged: never form values, ids of other users, or tokens.
  console.error(`[requests] ${where} failed:`, error instanceof Error ? error.name : "unknown");
}

const uuid = z.string().uuid();
function idFrom(form: FormData, name: string): string | null {
  const parsed = uuid.safeParse(String(form.get(name) ?? ""));
  return parsed.success ? parsed.data : null;
}

/** Logged-in user or a redirect to login that returns to `returnTo`. */
async function requireUser(returnTo: string) {
  const session = await getCurrentSession();
  if (!session) redirect(`${routes.login}?next=${encodeURIComponent(returnTo)}`);
  return session;
}

async function allowed(key: string, limit: number, windowSec: number): Promise<boolean> {
  const result = await createPgRateLimiter(getDb()).hit(key, { limit, windowSec }, new Date());
  return result.allowed;
}

async function audit(action: string, actorUserId: string, entityType: string, entityId: string, metadata?: Record<string, unknown>) {
  await createPgAuditSink(getDb())
    .record({ action, at: new Date(), actorUserId, entityType, entityId, metadata })
    .catch((error: unknown) => logFailure("audit", error));
}

function refreshRequestPages(id?: string) {
  revalidatePath(routes.requests);
  revalidatePath(routes.myRequests);
  revalidatePath(routes.myOffers);
  if (id) revalidatePath(routes.request(id));
}

// ------------------------------------------------------------------ buyer: create / edit / cancel

export async function createRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requireUser(routes.newRequest);
  const values = collectValues(form);

  const parsed = parseRequestForm(form);
  if (!parsed.ok) return { errors: parsed.errors, values };

  let id: string;
  try {
    // 5 new requests per hour per user (on top of the "max open requests" rule).
    if (!(await allowed(`request_create:user:${session.user.id}`, 5, 3600))) return { error: e.rateLimited, values };

    const result = await createRequest(getDb(), {
      userId: session.user.id,
      data: parsed.data,
      now: new Date(),
      maxOpen: MAX_OPEN_REQUESTS_PER_USER,
    });
    if (!result.ok) {
      return result.code === "too_many_open"
        ? { error: e.tooManyOpen, values }
        : { errors: { categorySlug: "invalid" }, values };
    }
    id = result.id;
  } catch (error) {
    logFailure("createRequest", error);
    return { error: e.unavailable, values };
  }

  await audit("request.created", session.user.id, "request", id);
  refreshRequestPages(id);
  redirect(routes.request(id)); // outside try/catch: redirect() works by throwing
}

export async function updateRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = idFrom(form, "requestId");
  if (!id) return { error: e.invalidInput };
  const session = await requireUser(routes.requestEdit(id));
  const values = collectValues(form);

  const parsed = parseRequestForm(form);
  if (!parsed.ok) return { errors: parsed.errors, values };

  try {
    if (!(await allowed(`request_edit:user:${session.user.id}`, 30, 3600))) return { error: e.rateLimited, values };
    const result = await updateRequest(getDb(), { requestId: id, userId: session.user.id, data: parsed.data, now: new Date() });
    if (!result.ok) {
      if (result.code === "category_invalid") return { errors: { categorySlug: "invalid" }, values };
      return { error: result.code === "not_found" ? e.notFound : e.notEditable, values };
    }
  } catch (error) {
    logFailure("updateRequest", error);
    return { error: e.unavailable, values };
  }

  await audit("request.updated", session.user.id, "request", id);
  refreshRequestPages(id);
  redirect(routes.request(id));
}

export async function cancelRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = idFrom(form, "requestId");
  if (!id) return { error: e.invalidInput };
  const session = await requireUser(routes.request(id));

  try {
    if (!(await allowed(`request_edit:user:${session.user.id}`, 30, 3600))) return { error: e.rateLimited };
    const result = await cancelRequest(getDb(), { requestId: id, userId: session.user.id, now: new Date() });
    if (!result.ok) return { error: result.code === "not_found" ? e.notFound : e.notCancellable };
  } catch (error) {
    logFailure("cancelRequest", error);
    return { error: e.unavailable };
  }

  await audit("request.cancelled", session.user.id, "request", id);
  refreshRequestPages(id);
  redirect(routes.myRequests);
}

// ------------------------------------------------------------------ seller: offer submit / withdraw

export async function submitOfferAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = idFrom(form, "requestId");
  if (!id) return { error: e.invalidInput };
  const session = await requireUser(routes.request(id));
  const values = collectValues(form);

  const parsed = parseOfferForm(form);
  if (!parsed.ok) return { errors: parsed.errors, values };

  try {
    const sql = getDb();
    const seller = await getSellerIdentity(sql, session.user.id);
    if (!seller || !seller.hasSellerRole) return { error: e.notASeller, values };
    if (!seller.verified) return { error: e.sellerNotVerified, values };

    // 30 offers per hour per seller.
    if (!(await allowed(`offer_submit:seller:${seller.sellerProfileId}`, 30, 3600))) return { error: e.rateLimited, values };

    const result = await submitOffer(sql, {
      requestId: id,
      sellerProfileId: seller.sellerProfileId,
      sellerUserId: session.user.id,
      data: parsed.data,
      now: new Date(),
    });
    if (!result.ok) {
      const message = result.code === "own_request" ? e.ownRequest : result.code === "offer_locked" ? e.offerLocked : e.requestClosed;
      return { error: message, values };
    }
    await audit(result.created ? "offer.submitted" : "offer.updated", session.user.id, "offer", result.offerId, { version: result.version });
    if (result.created) {
      // Tell the request owner about a NEW offer (edits of an existing offer do not notify again).
      const owner = await getRequestOwner(sql, id).catch(() => null);
      if (owner) await notifyBestEffort(sql, { userId: owner.userId, kind: "offer_received", params: { item: owner.title }, link: routes.request(id) });
    }
    refreshRequestPages(id);
    return { ok: true, message: result.created ? fa.requests.offer.submitted : fa.requests.offer.updated };
  } catch (error) {
    logFailure("submitOffer", error);
    return { error: e.unavailable, values };
  }
}

export async function withdrawOfferAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = idFrom(form, "requestId");
  if (!id) return { error: e.invalidInput };
  const session = await requireUser(routes.request(id));

  try {
    const sql = getDb();
    const seller = await getSellerIdentity(sql, session.user.id);
    if (!seller) return { error: e.notASeller };
    if (!(await allowed(`offer_submit:seller:${seller.sellerProfileId}`, 30, 3600))) return { error: e.rateLimited };

    const done = await withdrawOffer(sql, { requestId: id, sellerProfileId: seller.sellerProfileId, now: new Date() });
    if (!done) return { error: e.cannotWithdraw };
    await audit("offer.withdrawn", session.user.id, "request", id);
    refreshRequestPages(id);
    return { ok: true, message: fa.requests.offer.withdrawn };
  } catch (error) {
    logFailure("withdrawOffer", error);
    return { error: e.unavailable };
  }
}

// ------------------------------------------------------------------ buyer: select / unselect

const selectMessages: Record<SelectRefusal | "not_found", string> = {
  not_owner: e.notFound,
  not_found: e.notFound,
  request_not_open: e.requestClosed,
  offer_not_active: e.offerNotActive,
  offer_changed: e.offerChanged,
  offer_not_eligible: e.offerNotEligible,
};

export async function selectOfferAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const requestId = idFrom(form, "requestId");
  const offerId = idFrom(form, "offerId");
  const version = Number(normalizeDigits(String(form.get("version") ?? "")));
  if (!requestId || !offerId || !Number.isSafeInteger(version) || version < 1) return { error: e.invalidInput };
  const session = await requireUser(routes.request(requestId));

  try {
    if (!(await allowed(`request_edit:user:${session.user.id}`, 30, 3600))) return { error: e.rateLimited };
    const result = await selectOffer(getDb(), {
      requestId,
      offerId,
      ownerUserId: session.user.id,
      seenVersion: version,
      now: new Date(),
    });
    if (!result.ok) {
      refreshRequestPages(requestId); // the page may be stale (offer changed/withdrawn): show fresh data
      return { error: selectMessages[result.code] };
    }
    await audit("offer.selected", session.user.id, "offer", offerId, { requestId, version });
    const chosen = await getOfferSeller(getDb(), offerId).catch(() => null);
    if (chosen) await notifyBestEffort(getDb(), { userId: chosen.userId, kind: "offer_selected", params: { item: chosen.title }, link: routes.request(requestId) });
    refreshRequestPages(requestId);
    return { ok: true, message: fa.requests.offer.selectedDone };
  } catch (error) {
    logFailure("selectOffer", error);
    return { error: e.unavailable };
  }
}

export async function unselectOfferAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const requestId = idFrom(form, "requestId");
  if (!requestId) return { error: e.invalidInput };
  const session = await requireUser(routes.request(requestId));

  try {
    if (!(await allowed(`request_edit:user:${session.user.id}`, 30, 3600))) return { error: e.rateLimited };
    const previous = await getSelectedOfferSeller(getDb(), requestId).catch(() => null); // must be read BEFORE the selection is cleared
    const result = await unselectOffer(getDb(), { requestId, ownerUserId: session.user.id, now: new Date() });
    if (!result.ok) return { error: e.notFound };
    if (previous) await notifyBestEffort(getDb(), { userId: previous.userId, kind: "offer_unselected", params: { item: previous.title }, link: routes.request(requestId) });
    await audit("offer.unselected", session.user.id, "request", requestId);
    refreshRequestPages(requestId);
    return { ok: true, message: fa.requests.offer.unselectedDone };
  } catch (error) {
    logFailure("unselectOffer", error);
    return { error: e.unavailable };
  }
}

// ------------------------------------------------------------------ other buyers: add / remove demand

export async function supportRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = idFrom(form, "requestId");
  const quantityText = normalizeDigits(String(form.get("quantity") ?? "")).trim();
  if (!id || !/^\d{1,5}$/.test(quantityText)) return { error: e.invalidInput };
  const quantity = Number(quantityText);
  const session = await requireUser(routes.request(id));

  try {
    if (!(await allowed(`support:user:${session.user.id}`, 20, 60))) return { error: e.rateLimited };
    const sql = getDb();
    const request = await getRequestDetail(sql, {
      id,
      now: new Date(),
      includeDemo: includeDemoData(),
      viewerUserId: session.user.id,
      viewerSellerId: null,
    });
    if (!request) return { error: e.notFound };

    const check = checkSupport({
      isOwner: request.buyerUserId === session.user.id,
      isRequestOpen: request.displayStatus === "waiting_offers" || request.displayStatus === "receiving_offers",
      quantity,
    });
    if (!check.ok) {
      return { error: check.code === "own_request" ? e.ownRequest : check.code === "request_closed" ? e.requestClosed : e.quantityOutOfRange };
    }

    // The statement re-checks "open" and "not the owner" atomically.
    if (!(await upsertSupport(sql, { requestId: id, userId: session.user.id, quantity, now: new Date() }))) {
      return { error: e.requestClosed };
    }
    await audit("request.support_saved", session.user.id, "request", id, { quantity });
    refreshRequestPages(id);
    return { ok: true, message: fa.requests.demand.saved };
  } catch (error) {
    logFailure("supportRequest", error);
    return { error: e.unavailable };
  }
}

export async function withdrawSupportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = idFrom(form, "requestId");
  if (!id) return { error: e.invalidInput };
  const session = await requireUser(routes.request(id));

  try {
    if (!(await allowed(`support:user:${session.user.id}`, 20, 60))) return { error: e.rateLimited };
    await withdrawSupport(getDb(), { requestId: id, userId: session.user.id, now: new Date() });
    await audit("request.support_withdrawn", session.user.id, "request", id);
    refreshRequestPages(id);
    return { ok: true, message: fa.requests.demand.withdrawn };
  } catch (error) {
    logFailure("withdrawSupport", error);
    return { error: e.unavailable };
  }
}
