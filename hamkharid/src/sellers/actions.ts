"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { parseListingForm } from "@/domain/listing";
import { parseSellerRegistration, makeStoreSlug } from "@/domain/seller-onboarding";
import { isRedirectError, logFailure, rateAllowed, requireUser, uuidFrom } from "@/lib/action-helpers";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { collectValues, type ActionState } from "@/requests/types-actions";
import { checkUploads, imageObjectKey, isTrustedBlobUrl, type UploadRefusal } from "@/storage/image";
import { getImageStorage } from "@/storage/service";
import { cancelListing, createListing, getSellerOverview, registerSeller } from "./queries";

const reg = fa.sellerReg.errors;
const le = fa.listings.errors;

/** Postgres unique violation on the slug: pick another random slug and try again. */
function isSlugCollision(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505" &&
    String((error as { constraint_name?: string }).constraint_name ?? "").includes("slug");
}

export async function registerSellerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requireUser(routes.sellerRegister);
  const values = collectValues(form);
  const parsed = parseSellerRegistration(form);
  if (!parsed.ok) return { errors: parsed.errors, values };

  try {
    // 5 submissions per day per user is far more than a real seller needs.
    if (!(await rateAllowed(`seller_register:user:${session.user.id}`, 5, 86_400))) return { error: reg.rateLimited, values };

    let result: Awaited<ReturnType<typeof registerSeller>> | null = null;
    for (let attempt = 0; attempt < 3 && !result; attempt++) {
      try {
        result = await registerSeller(getDb(), {
          userId: session.user.id,
          data: parsed.data,
          slug: makeStoreSlug(randomBytes(6).toString("hex")),
          now: new Date(),
        });
      } catch (error) {
        if (!isSlugCollision(error) || attempt === 2) throw error;
      }
    }
    if (!result) return { error: reg.unavailable, values };
    if (!result.ok) return { error: result.code === "pending_already" ? reg.pendingAlready : reg.alreadyActive, values };

    revalidatePath(routes.sellerRegister);
    revalidatePath(routes.notifications);
    return { ok: true, message: fa.sellerReg.submitted };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("sellers", "register", error);
    return { error: reg.unavailable, values };
  }
}

// ---------------------------------------------------------------- listings

const UPLOAD_ERRORS: Record<UploadRefusal, string> = {
  too_many: le.upload_too_many,
  too_large: le.upload_too_large,
  total_too_large: le.upload_total_too_large,
  bad_type: le.upload_bad_type,
};

export async function createListingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requireUser(routes.sellerNewListing);
  const values = collectValues(form);
  const parsed = parseListingForm(form);
  if (!parsed.ok) return { errors: parsed.errors, values };

  // Read and verify the files BEFORE anything is stored: type from magic bytes, count and size limits.
  const files = form.getAll("images").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f && f.size > 0);
  const loaded = await Promise.all(files.map(async (f) => ({ bytes: new Uint8Array(await f.arrayBuffer()) })));
  const check = checkUploads(loaded);
  if (!check.ok) return { error: UPLOAD_ERRORS[check.code], values };

  try {
    const sql = getDb();
    const seller = await getSellerOverview(sql, session.user.id);
    if (!seller || seller.status !== "verified") return { error: le.notVerified, values };
    if (!(await rateAllowed(`listing_create:seller:${seller.id}`, 10, 3600))) return { error: le.rateLimited, values };

    const imageUrls: string[] = [];
    if (loaded.length > 0) {
      const storage = getImageStorage();
      if (!storage) return { error: le.upload_failed, values };
      try {
        for (const [i, file] of loaded.entries()) {
          const type = check.types[i];
          if (!type) throw new Error("type missing");
          const key = imageObjectKey(seller.id, randomBytes(16).toString("hex"), type.ext);
          const { url } = await storage.put({ key, bytes: file.bytes, contentType: type.mime });
          if (!isTrustedBlobUrl(url)) throw new Error("untrusted url");
          imageUrls.push(url);
        }
      } catch (error) {
        logFailure("sellers", "imageUpload", error);
        return { error: le.upload_failed, values };
      }
    }

    const result = await createListing(sql, { sellerProfileId: seller.id, data: parsed.data, imageUrls, now: new Date() });
    if (!result.ok) {
      const map = { not_verified: le.notVerified, category_invalid: le.categoryInvalid, limit_reached: le.limitReached } as const;
      return { error: map[result.code], values };
    }
    revalidatePath(routes.sellerListings);
    revalidatePath(routes.groupBuys);
    redirect(`${routes.sellerListings}?created=1`);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("sellers", "createListing", error);
    return { error: le.unavailable, values };
  }
}

export async function cancelListingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = uuidFrom(form, "groupBuyId");
  if (!id) return { error: le.notFound };
  const session = await requireUser(routes.sellerListings);
  try {
    const sql = getDb();
    const seller = await getSellerOverview(sql, session.user.id);
    if (!seller) return { error: le.notVerified };
    if (!(await rateAllowed(`listing_cancel:seller:${seller.id}`, 20, 3600))) return { error: le.rateLimited };
    const result = await cancelListing(sql, { groupBuyId: id, sellerProfileId: seller.id, now: new Date() });
    if (!result.ok) return { error: result.code === "not_found" ? le.notFound : le[result.code] };
    revalidatePath(routes.sellerListings);
    revalidatePath(routes.groupBuys);
    revalidatePath(routes.groupBuy(id));
    return { ok: true, message: fa.listings.cancelled };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    logFailure("sellers", "cancelListing", error);
    return { error: le.unavailable };
  }
}
