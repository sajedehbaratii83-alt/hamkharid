import { describe, expect, it } from "vitest";
import { fa } from "../messages/fa";
import type { PaymentPolicy } from "../domain/payment-policy";
import { groupCheckoutRules } from "./rules";

const base: PaymentPolicy = {
  groupBuyPaymentTiming: "pay_on_join",
  groupBuyPriceRule: "final_tier_for_all",
  groupBuyFailedThreshold: "refund_all",
  groupBuyWithdrawBeforeClose: true,
  buyerCancelUntil: "before_shipping",
  orderPaymentWindowMinutes: 30,
  completionGraceDays: 0,
};

describe("groupCheckoutRules", () => {
  const c = fa.orders.checkout;

  it("states exactly what the policy enforces", () => {
    expect(groupCheckoutRules(base)).toEqual([c.ruleFinalTier, c.ruleFailed, c.ruleWithdrawAllowed, c.ruleCancelBeforeShipping]);
  });

  it("changes with the policy (price rule, withdrawal, cancel window)", () => {
    const other = groupCheckoutRules({ ...base, groupBuyPriceRule: "price_at_join", groupBuyWithdrawBeforeClose: false, buyerCancelUntil: "before_processing" });
    expect(other).toEqual([c.rulePriceAtJoin, c.ruleFailed, c.ruleWithdrawDenied, c.ruleCancelBeforeProcessing]);
  });
});
