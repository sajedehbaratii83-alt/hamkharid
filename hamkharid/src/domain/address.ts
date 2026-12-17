import { normalizeDigits } from "../lib/persian";
import { normalizeIranMobile } from "../lib/phone";
import { cleanText, type FieldErrors, type FormLike } from "./request.schema";

export interface ShippingAddress {
  recipient: string;
  phoneE164: string;
  city: string;
  address: string;
  postalCode: string;
}

/** Validate the delivery address entered at checkout. Personal data: collected only when buying. */
export function parseAddressForm(form: FormLike): { ok: true; data: ShippingAddress } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};

  const recipient = cleanText(form.get("recipient"));
  if (recipient === "") errors.recipient = "required";
  else if (recipient.length < 2) errors.recipient = "too_short";
  else if (recipient.length > 80) errors.recipient = "too_long";

  const rawPhone = cleanText(form.get("phone"));
  const phoneE164 = rawPhone === "" ? null : normalizeIranMobile(rawPhone);
  if (rawPhone === "") errors.phone = "required";
  else if (!phoneE164) errors.phone = "invalid";

  const city = cleanText(form.get("city"));
  if (city === "") errors.city = "required";
  else if (city.length < 2) errors.city = "too_short";
  else if (city.length > 60) errors.city = "too_long";

  const address = cleanText(form.get("address"));
  if (address === "") errors.address = "required";
  else if (address.length < 10) errors.address = "too_short";
  else if (address.length > 300) errors.address = "too_long";

  const rawPostal = normalizeDigits(cleanText(form.get("postalCode"))).replace(/[\s-]/g, "");
  if (rawPostal === "") errors.postalCode = "required";
  else if (!/^\d{10}$/.test(rawPostal)) errors.postalCode = "invalid";

  if (Object.keys(errors).length > 0 || !phoneE164) return { ok: false, errors };
  return { ok: true, data: { recipient, phoneE164, city, address, postalCode: rawPostal } };
}
