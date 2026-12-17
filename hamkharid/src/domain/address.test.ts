import { describe, expect, it } from "vitest";
import { parseAddressForm } from "./address";
import type { FormLike } from "./request.schema";

const form = (o: Record<string, string>): FormLike => ({ get: (n) => o[n] ?? null, getAll: (n) => (o[n] ? [o[n]] : []) });
const valid = { recipient: "علی رضایی", phone: "09123456789", city: "مشهد", address: "خیابان امام رضا، پلاک ۱۰", postalCode: "9187612345" };

describe("parseAddressForm", () => {
  it("accepts a valid address and normalizes phone and digits", () => {
    const r = parseAddressForm(form({ ...valid, phone: "۰۹۱۲۳۴۵۶۷۸۹", postalCode: "۹۱۸۷۶۱۲۳۴۵" }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.phoneE164).toBe("+989123456789");
      expect(r.data.postalCode).toBe("9187612345");
    }
  });

  it("reports field errors", () => {
    const r = parseAddressForm(form({ recipient: "a", phone: "123", city: "", address: "کوتاه", postalCode: "123" }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toEqual({ recipient: "too_short", phone: "invalid", city: "required", address: "too_short", postalCode: "invalid" });
    }
  });

  it("requires every field", () => {
    const r = parseAddressForm(form({}));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["address", "city", "phone", "postalCode", "recipient"]);
  });

  it("enforces length limits and a 10-digit postal code", () => {
    expect(parseAddressForm(form({ ...valid, address: "x".repeat(301) })).ok).toBe(false);
    expect(parseAddressForm(form({ ...valid, recipient: "x".repeat(81) })).ok).toBe(false);
    expect(parseAddressForm(form({ ...valid, postalCode: "91876123456" })).ok).toBe(false);
    expect(parseAddressForm(form({ ...valid, postalCode: "9187-61234 5" })).ok).toBe(true);
  });
});
