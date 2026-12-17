"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { isCity } from "@/domain/cities";
import { cleanText } from "@/domain/request.schema";
import { isRedirectError, logFailure, rateAllowed, requireUser } from "@/lib/action-helpers";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import type { ActionState } from "@/requests/types-actions";
import { updateBuyerProfile } from "./queries";

const e = fa.buyerDash.errors;

export async function updateProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = cleanText(form.get("displayName"));
  const city = cleanText(form.get("defaultCity"));
  if (name !== "" && (name.length < 2 || name.length > 60)) return { error: e.invalidName };
  if (city !== "" && !isCity(city)) return { error: e.invalidCity };

  try {
    const session = await requireUser(routes.account);
    if (!(await rateAllowed(`profile:user:${session.user.id}`, 20, 3600))) return { error: e.rateLimited };
    await updateBuyerProfile(getDb(), { userId: session.user.id, displayName: name || null, defaultCity: city || null, now: new Date() });
    revalidatePath(routes.account);
    return { ok: true, message: fa.buyerDash.saved };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("buyers", "updateProfile", error);
    return { error: e.unavailable };
  }
}
