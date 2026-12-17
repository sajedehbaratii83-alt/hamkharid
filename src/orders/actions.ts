"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createPgAuditSink, createPgRateLimiter } from "@/auth/pg-store";
import { getCurrentSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { parseAddressForm } from "@/domain/address";
import { cleanText } from "@/domain/request.schema";
import { normalizeDigits } from "@/lib/persian";
import { getEnv } from "@/lib/env";
import { isProductionEnv } from "@/lib/env.schema";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { includeDemoData } from "@/marketplace/service";
import type { NotificationKind } from "@/domain/notification";
import { getOrderParties, notifyBestEffort } from "@/notifications/queries";
import { getSellerIdentity } from "@/requests/queries";
import { collectValues, type ActionState } from "@/requests/types-actions";
import { createGroupBuyOrder, createRfqOrder, type CreateOrderResult } from "./queries";
import {
  buyerConfirmDelivery,
  cancelOrderByBuyer,
  createPaymentAttempt,
  processPendingRefunds,
  sellerShip,
  sellerStartProcessing,
} from "./payment-flow";
import { getPayments, getProvider, getTestProvider, handleWebhook } from "./service";

const e = fa.orders.errors;
const uuid = z.string().uuid();

function logFailure(where: string, error: unknown) {
  console.error(`[orders] ${where} failed:`, error instanceof Error ? error.name : "unknown");
}

function idFrom(form: FormData, name: string): string | null {
  const parsed = uuid.safeParse(String(form.get(name) ?? ""));
  return parsed.success ? parsed.data : null;
}

async function requireUser(returnTo: string) {
  const session = await getCurrentSession();
  if (!session) redirect(`${routes.login}?next=${encodeURIComponent(returnTo)}`);
  return session;
}

async function allowed(key: string, limit: number, windowSec: number): Promise<boolean> {
  const result = await createPgRateLimiter(getDb()).hit(key, { limit, windowSec }, new Date());
  return result.allowed;
}

async function audit(action: string, actorUserId: string, entityId: string, metadata?: Record<string, unknown>) {
  await createPgAuditSink(getDb())
    .record({ action, at: new Date(), actorUserId, entityType: "order", entityId, metadata })
    .catch((error: unknown) => logFailure("audit", error));
}

/** Tell the other side of an order that something happened. Never blocks or fails the real action. */
async function notifyOrder(orderId: string, to: "buyer" | "seller", kind: NotificationKind) {
  try {
    const db = getDb();
    const parties = await getOrderParties(db, orderId);
    if (!parties) return;
    await notifyBestEffort(db, {
      userId: to === "buyer" ? parties.buyerUserId : parties.sellerUserId,
      kind,
      params: { code: parties.code, item: parties.item },
      link: to === "buyer" ? routes.order(orderId) : routes.mySales,
    });
  } catch (error) {
    logFailure("notifyOrder", error);
  }
}

const REFUSALS: Record<string, string> = {
  not_found: e.notFound,
  not_open: e.not_open,
  not_started: e.not_started,
  ended: e.ended,
  full: e.full,
  quantity_out_of_range: e.quantity_out_of_range,
  own_listing: e.own_listing,
  offer_not_selected: e.offer_not_selected,
  offer_expired: e.offer_expired,
};

/** Shared tail of both checkouts: start the payment for the created order and redirect to the gateway. */
async function payAndRedirect(orderId: string, userId: string, created: boolean): Promise<ActionState> {
  const provider = getProvider();
  if (!provider) return { error: e.paymentsOff };
  const result = await createPaymentAttempt(getDb(), { orderId, userId, provider, now: new Date() });
  if (created) await audit("order.created", userId, orderId);
  if (!result.ok) {
    if (result.code === "provider_error") return { error: e.providerError };
    redirect(routes.order(orderId)); // for example when the payment window is over: the order page explains
  }
  await audit("payment.started", userId, orderId, { paymentId: result.paymentId });
  revalidatePath(routes.myOrders);
  redirect(result.redirectUrl);
}

function readQuantity(form: FormData): number | null {
  const text = normalizeDigits(String(form.get("quantity") ?? "")).trim();
  return /^\d{1,5}$/.test(text) ? Number(text) : null;
}

type OrderOutcome = { ok: true; orderId: string; created: boolean } | { ok: false; state: ActionState };

function handleOrderResult(result: CreateOrderResult): OrderOutcome {
  if (result.ok) return { ok: true, orderId: result.orderId, created: result.created };
  if (result.code === "already_has_order") redirect(routes.order(result.orderId));
  return { ok: false, state: { error: REFUSALS[result.code] ?? e.unavailable } };
}

// ------------------------------------------------------------------ checkout

export async function startGroupBuyCheckoutAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const groupBuyId = idFrom(form, "groupBuyId");
  const idempotencyKey = idFrom(form, "idempotencyKey");
  const quantity = readQuantity(form);
  if (!groupBuyId || !idempotencyKey || quantity === null) return { error: e.invalidInput };
  const session = await requireUser(routes.checkoutGroupBuy(groupBuyId));
  const values = collectValues(form);

  const payments = getPayments();
  if (!payments.enabled) return { error: e.paymentsOff, values };
  const address = parseAddressForm(form);
  if (!address.ok) return { errors: address.errors, values };

  try {
    if (!(await allowed(`checkout:user:${session.user.id}`, 10, 600))) return { error: e.rateLimited, values };
    const result = await createGroupBuyOrder(getDb(), {
      userId: session.user.id,
      groupBuyId,
      quantity,
      address: address.data,
      idempotencyKey,
      policy: payments.policy,
      now: new Date(),
      includeDemo: includeDemoData(),
    });
    const outcome = handleOrderResult(result);
    if (!outcome.ok) return { ...outcome.state, values };
    return { ...(await payAndRedirect(outcome.orderId, session.user.id, outcome.created)), values };
  } catch (error) {
    if (isRedirect(error)) throw error;
    logFailure("startGroupBuyCheckout", error);
    return { error: e.unavailable, values };
  }
}

export async function startRfqCheckoutAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const offerId = idFrom(form, "offerId");
  const idempotencyKey = idFrom(form, "idempotencyKey");
  const quantity = readQuantity(form);
  if (!offerId || !idempotencyKey || quantity === null) return { error: e.invalidInput };
  const session = await requireUser(routes.checkoutOffer(offerId));
  const values = collectValues(form);

  const payments = getPayments();
  if (!payments.enabled) return { error: e.paymentsOff, values };
  const address = parseAddressForm(form);
  if (!address.ok) return { errors: address.errors, values };

  try {
    if (!(await allowed(`checkout:user:${session.user.id}`, 10, 600))) return { error: e.rateLimited, values };
    const result = await createRfqOrder(getDb(), {
      userId: session.user.id,
      offerId,
      quantity,
      address: address.data,
      idempotencyKey,
      policy: payments.policy,
      now: new Date(),
    });
    const outcome = handleOrderResult(result);
    if (!outcome.ok) return { ...outcome.state, values };
    return { ...(await payAndRedirect(outcome.orderId, session.user.id, outcome.created)), values };
  } catch (error) {
    if (isRedirect(error)) throw error;
    logFailure("startRfqCheckout", error);
    return { error: e.unavailable, values };
  }
}

/** Next.js implements redirect()/notFound() by throwing: never swallow those. */
function isRedirect(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error && typeof (error as { digest: unknown }).digest === "string" && /^NEXT_(REDIRECT|NOT_FOUND)/.test((error as { digest: string }).digest);
}

// ------------------------------------------------------------------ buyer: pay / cancel / confirm delivery

export async function payOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const orderId = idFrom(form, "orderId");
  if (!orderId) return { error: e.invalidInput };
  const session = await requireUser(routes.order(orderId));
  try {
    if (!getPayments().enabled) return { error: e.paymentsOff };
    if (!(await allowed(`checkout:user:${session.user.id}`, 10, 600))) return { error: e.rateLimited };
    const provider = getProvider();
    if (!provider) return { error: e.paymentsOff };
    const result = await createPaymentAttempt(getDb(), { orderId, userId: session.user.id, provider, now: new Date() });
    if (!result.ok) {
      const map = { not_found: e.notFound, not_payable: e.notPayable, window_over: e.windowOver, too_many_attempts: e.tooManyAttempts, provider_error: e.providerError } as const;
      return { error: map[result.code] };
    }
    await audit("payment.started", session.user.id, orderId, { paymentId: result.paymentId });
    redirect(result.redirectUrl);
  } catch (error) {
    if (isRedirect(error)) throw error;
    logFailure("payOrder", error);
    return { error: e.unavailable };
  }
}

export async function cancelOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const orderId = idFrom(form, "orderId");
  if (!orderId) return { error: e.invalidInput };
  const session = await requireUser(routes.order(orderId));
  try {
    const payments = getPayments();
    if (!payments.enabled) return { error: e.paymentsOff };
    if (!(await allowed(`order_action:user:${session.user.id}`, 20, 600))) return { error: e.rateLimited };

    const result = await cancelOrderByBuyer(getDb(), { orderId, userId: session.user.id, policy: payments.policy, now: new Date() });
    if (!result.ok) {
      const map = { not_found: e.notFound, not_cancellable: e.not_cancellable, withdraw_not_allowed: e.withdraw_not_allowed, too_late: e.too_late } as const;
      return { error: map[result.code] };
    }
    await audit("order.cancelled", session.user.id, orderId, { refund: result.refund });
    await notifyOrder(orderId, "seller", "order_cancelled");

    // Best effort: send the queued refund now. The daily job retries anything that did not go through.
    const provider = getProvider();
    if (result.refund && provider) await processPendingRefunds(getDb(), provider, new Date(), 5).catch((error: unknown) => logFailure("refund", error));
    revalidatePath(routes.order(orderId));
    revalidatePath(routes.myOrders);
    return { ok: true, message: result.refund ? fa.orders.detail.cancelWithRefund : fa.orders.detail.cancelNoRefund };
  } catch (error) {
    logFailure("cancelOrder", error);
    return { error: e.unavailable };
  }
}

export async function confirmDeliveryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const orderId = idFrom(form, "orderId");
  if (!orderId) return { error: e.invalidInput };
  const session = await requireUser(routes.order(orderId));
  try {
    if (!(await allowed(`order_action:user:${session.user.id}`, 20, 600))) return { error: e.rateLimited };
    const result = await buyerConfirmDelivery(getDb(), { orderId, userId: session.user.id, now: new Date() });
    if (!result.ok) return { error: result.code === "not_found" ? e.notFound : e.wrong_status };
    await audit("order.delivery_confirmed", session.user.id, orderId);
    await notifyOrder(orderId, "seller", "order_delivered");
    revalidatePath(routes.order(orderId));
    revalidatePath(routes.mySales);
    return { ok: true, message: fa.orders.sales.done };
  } catch (error) {
    logFailure("confirmDelivery", error);
    return { error: e.unavailable };
  }
}

// ------------------------------------------------------------------ seller fulfillment

async function requireVerifiedSeller(returnTo: string) {
  const session = await requireUser(returnTo);
  const seller = await getSellerIdentity(getDb(), session.user.id);
  if (!seller || !seller.verified || !seller.hasSellerRole) return null;
  return { session, seller };
}

export async function startProcessingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const orderId = idFrom(form, "orderId");
  if (!orderId) return { error: e.invalidInput };
  try {
    const ctx = await requireVerifiedSeller(routes.mySales);
    if (!ctx) return { error: e.notASeller };
    if (!(await allowed(`order_action:seller:${ctx.seller.sellerProfileId}`, 60, 600))) return { error: e.rateLimited };
    const result = await sellerStartProcessing(getDb(), { orderId, sellerProfileId: ctx.seller.sellerProfileId, actorUserId: ctx.session.user.id, now: new Date() });
    if (!result.ok) return { error: result.code === "not_found" ? e.notFound : e.wrong_status };
    await audit("order.processing_started", ctx.session.user.id, orderId);
    await notifyOrder(orderId, "buyer", "order_processing");
    revalidatePath(routes.mySales);
    return { ok: true, message: fa.orders.sales.done };
  } catch (error) {
    if (isRedirect(error)) throw error;
    logFailure("startProcessing", error);
    return { error: e.unavailable };
  }
}

export async function shipOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const orderId = idFrom(form, "orderId");
  const carrier = cleanText(form.get("carrier"));
  const trackingCode = cleanText(form.get("trackingCode"));
  const note = cleanText(form.get("note"));
  if (!orderId || carrier.length < 2 || carrier.length > 60 || trackingCode.length < 3 || trackingCode.length > 60 || note.length > 300) {
    return { error: e.invalidInput };
  }
  try {
    const ctx = await requireVerifiedSeller(routes.mySales);
    if (!ctx) return { error: e.notASeller };
    if (!(await allowed(`order_action:seller:${ctx.seller.sellerProfileId}`, 60, 600))) return { error: e.rateLimited };
    const result = await sellerShip(getDb(), {
      orderId,
      sellerProfileId: ctx.seller.sellerProfileId,
      actorUserId: ctx.session.user.id,
      carrier,
      trackingCode,
      note: note || null,
      now: new Date(),
    });
    if (!result.ok) return { error: result.code === "not_found" ? e.notFound : e.wrong_status };
    await audit("order.shipped", ctx.session.user.id, orderId);
    await notifyOrder(orderId, "buyer", "order_shipped");
    revalidatePath(routes.mySales);
    return { ok: true, message: fa.orders.sales.done };
  } catch (error) {
    if (isRedirect(error)) throw error;
    logFailure("shipOrder", error);
    return { error: e.unavailable };
  }
}

// ------------------------------------------------------------------ development gateway

/** DEV ONLY: the fake gateway page calls this. It refuses to run in production. */
export async function devSimulatePaymentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (isProductionEnv(getEnv())) notFound();
  const ref = idFrom(form, "ref");
  const result = String(form.get("result") ?? "");
  if (!ref || (result !== "succeeded" && result !== "failed")) return { error: e.invalidInput };

  const payments = getPayments();
  const provider = getTestProvider();
  if (!payments.enabled || !provider) return { error: e.paymentsOff };

  const signed = await provider.simulateResult(ref, result, payments.webhookSecret);
  if (!signed) return { error: fa.orders.dev.done };

  // Exactly what a real gateway would do: POST the signed body to our webhook handler.
  await handleWebhook(signed.rawBody, signed.signature);

  const tx = await provider.getTransaction(ref);
  const [row] = tx ? await getDb()<{ order_id: string }[]>`SELECT order_id FROM payments WHERE id = ${tx.payment_id}` : [];
  redirect(row ? routes.order(row.order_id) : routes.myOrders);
}
