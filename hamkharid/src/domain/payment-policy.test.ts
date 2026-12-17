import { describe, expect, it } from "vitest";
import { parsePaymentPolicy } from "./payment-policy";

const valid = {
  groupBuyPaymentTiming: "pay_on_join",
  groupBuyPriceRule: "final_tier_for_all",
  groupBuyFailedThreshold: "refund_all",
  groupBuyWithdrawBeforeClose: true,
  buyerCancelUntil: "before_shipping",
  orderPaymentWindowMinutes: 30,
  completionGraceDays: 0,
};

describe("parsePaymentPolicy", () => {
  it("accepts a complete policy", () => {
    const r = parsePaymentPolicy(JSON.stringify(valid));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.policy.groupBuyPriceRule).toBe("final_tier_for_all");
  });

  it("has NO default: missing or empty means disabled", () => {
    expect(parsePaymentPolicy(undefined).ok).toBe(false);
    expect(parsePaymentPolicy("").ok).toBe(false);
    expect(parsePaymentPolicy("   ").ok).toBe(false);
  });

  it("rejects invalid JSON", () => {
    const r = parsePaymentPolicy("{not json");
    expect(r.ok).toBe(false);
  });

  it("requires every field (no silent defaults)", () => {
    for (const key of Object.keys(valid)) {
      const copy: Record<string, unknown> = { ...valid };
      delete copy[key];
      expect(parsePaymentPolicy(JSON.stringify(copy)).ok).toBe(false);
    }
  });

  it("explicitly rejects options that are not implemented", () => {
    for (const timing of ["pay_after_threshold", "authorize_then_capture"]) {
      const r = parsePaymentPolicy(JSON.stringify({ ...valid, groupBuyPaymentTiming: timing }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain("groupBuyPaymentTiming");
    }
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, groupBuyFailedThreshold: "seller_decides" })).ok).toBe(false);
  });

  it("rejects out-of-range numbers, wrong types and unknown keys", () => {
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, orderPaymentWindowMinutes: 1 })).ok).toBe(false);
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, orderPaymentWindowMinutes: 30.5 })).ok).toBe(false);
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, completionGraceDays: -1 })).ok).toBe(false);
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, groupBuyWithdrawBeforeClose: "yes" })).ok).toBe(false);
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, buyerCancelUntil: "anytime" })).ok).toBe(false);
    expect(parsePaymentPolicy(JSON.stringify({ ...valid, surprise: true })).ok).toBe(false);
  });
});
