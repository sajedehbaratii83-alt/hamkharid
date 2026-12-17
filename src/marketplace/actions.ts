"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createPgAuditSink, createPgRateLimiter } from "@/auth/pg-store";
import { getCurrentSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { checkInterest, effectiveStatus, type InterestRefusal } from "@/domain/group-buy";
import { normalizeDigits } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { getInterestContext, upsertInterest, withdrawInterest } from "./queries";
import { includeDemoData } from "./service";
import type { InterestState } from "./types-actions";

const e = fa.market.errors;

function logFailure(where: string, error: unknown) {
  console.error(`[market] ${where} failed:`, error instanceof Error ? error.name : "unknown");
}

function parseId(formData: FormData): string | null {
  const parsed = z.string().uuid().safeParse(String(formData.get("groupBuyId") ?? ""));
  return parsed.success ? parsed.data : null;
}

/** Per-user brake on write actions: 20 per minute. */
async function userAllowed(userId: string): Promise<boolean> {
  const result = await createPgRateLimiter(getDb()).hit(
    `interest:user:${userId}`,
    { limit: 20, windowSec: 60 },
    new Date(),
  );
  return result.allowed;
}

/** Register or update NON-BINDING interest in a group purchase (no payment, not counted toward the threshold). */
export async function registerInterestAction(_prev: InterestState, formData: FormData): Promise<InterestState> {
  const id = parseId(formData);
  const quantityText = normalizeDigits(String(formData.get("quantity") ?? "")).trim();
  if (!id || !/^\d{1,5}$/.test(quantityText)) return { error: e.invalidInput };
  const quantity = Number(quantityText);

  const session = await getCurrentSession();
  if (!session) redirect(`${routes.login}?next=${encodeURIComponent(routes.groupBuy(id))}`);

  try {
    if (!(await userAllowed(session.user.id))) return { error: e.rateLimited };

    const sql = getDb();
    const now = new Date();
    const ctx = await getInterestContext(sql, id, includeDemoData());
    if (!ctx) return { error: e.notFound };

    const check = checkInterest({
      displayStatus: effectiveStatus(
        {
          status: ctx.status,
          minTotalQuantity: ctx.minTotalQuantity,
          confirmedQuantity: ctx.confirmedQuantity,
          startsAt: ctx.startsAt,
          endsAt: ctx.endsAt,
        },
        now,
      ),
      quantity,
      minPerBuyer: ctx.minPerBuyer,
      maxPerBuyer: ctx.maxPerBuyer,
      maxTotalQuantity: ctx.maxTotalQuantity,
      confirmedQuantity: ctx.confirmedQuantity,
      isOwnListing: ctx.sellerUserId === session.user.id,
    });
    if (!check.ok) return { error: e[check.code satisfies InterestRefusal] };

    const result = await upsertInterest(sql, { groupBuyId: id, userId: session.user.id, quantity, now });
    if (result === "already_confirmed") return { error: e.alreadyConfirmed };

    await createPgAuditSink(sql)
      .record({
        action: "group_buy.interest_saved",
        at: now,
        actorUserId: session.user.id,
        entityType: "group_purchase",
        entityId: id,
        metadata: { quantity },
      })
      .catch((error: unknown) => logFailure("audit", error));

    revalidatePath(routes.groupBuy(id));
    return { ok: true, message: fa.market.detail.interestSaved };
  } catch (error) {
    logFailure("registerInterest", error);
    return { error: e.unavailable };
  }
}

export async function withdrawInterestAction(_prev: InterestState, formData: FormData): Promise<InterestState> {
  const id = parseId(formData);
  if (!id) return { error: e.invalidInput };

  const session = await getCurrentSession();
  if (!session) redirect(`${routes.login}?next=${encodeURIComponent(routes.groupBuy(id))}`);

  try {
    if (!(await userAllowed(session.user.id))) return { error: e.rateLimited };
    const sql = getDb();
    const now = new Date();
    const done = await withdrawInterest(sql, { groupBuyId: id, userId: session.user.id, now });
    if (done) {
      await createPgAuditSink(sql)
        .record({
          action: "group_buy.interest_withdrawn",
          at: now,
          actorUserId: session.user.id,
          entityType: "group_purchase",
          entityId: id,
        })
        .catch((error: unknown) => logFailure("audit", error));
    }
    revalidatePath(routes.groupBuy(id));
    return { ok: true, message: fa.market.detail.interestWithdrawn };
  } catch (error) {
    logFailure("withdrawInterest", error);
    return { error: e.unavailable };
  }
}
