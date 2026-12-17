/**
 * Seller registration form. Same style as request.schema.ts: strict server-side parsing,
 * one short error CODE per field. Data is kept minimal on purpose: no ID scans, no bank data.
 */
import { normalizeDigits } from "../lib/persian";
import { isCity } from "./cities";
import { Collector, cleanText, oneOf, text, type FieldErrors, type FormLike } from "./request.schema";

export const BUSINESS_TYPES = ["individual", "company"] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export interface SellerRegistrationInput {
  storeName: string;
  city: string;
  description: string | null;
  serviceRegions: string | null;
  legalName: string;
  businessType: BusinessType;
  licenseNumber: string | null;
}

const LICENSE = /^[0-9A-Za-z\-/ ]{3,30}$/;

export function parseSellerRegistration(
  form: FormLike,
): { ok: true; data: SellerRegistrationInput } | { ok: false; errors: FieldErrors } {
  const c = new Collector();
  const storeName = text(c, form, "storeName", { min: 2, max: 80, required: true });
  const description = text(c, form, "description", { max: 500 });
  const serviceRegions = text(c, form, "serviceRegions", { max: 200 });
  const legalName = text(c, form, "legalName", { min: 3, max: 80, required: true });
  const businessType = oneOf(c, form.get("businessType"), "businessType", BUSINESS_TYPES);

  const city = cleanText(form.get("city"));
  if (city === "") c.fail("city", "required");
  else if (!isCity(city)) c.fail("city", "invalid");

  const licenseRaw = normalizeDigits(cleanText(form.get("licenseNumber")));
  let licenseNumber: string | null = null;
  if (licenseRaw !== "") {
    if (!LICENSE.test(licenseRaw)) c.fail("licenseNumber", licenseRaw.length > 30 ? "too_long" : "invalid");
    else licenseNumber = licenseRaw;
  }

  if (!c.ok) return { ok: false, errors: c.errors };
  return {
    ok: true,
    data: {
      storeName,
      city,
      description: description || null,
      serviceRegions: serviceRegions || null,
      legalName,
      businessType,
      licenseNumber,
    },
  };
}

/** Public store address. The name is Persian, so the slug is an opaque "shop-xxxxxxxx" (random part passed in for testability). */
export function makeStoreSlug(random: string): string {
  const cleaned = random.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  if (cleaned.length < 6) throw new RangeError("slug randomness too short");
  return `shop-${cleaned}`;
}
