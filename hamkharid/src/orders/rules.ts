import type { PaymentPolicy } from "../domain/payment-policy";
import { fa } from "../messages/fa";

/**
 * The rules a group-buy participant agrees to, shown at checkout. They are DERIVED from the payment policy,
 * never written by hand, so what the buyer reads is exactly what the system enforces.
 */
export function groupCheckoutRules(policy: PaymentPolicy): string[] {
  const c = fa.orders.checkout;
  return [
    policy.groupBuyPriceRule === "final_tier_for_all" ? c.ruleFinalTier : c.rulePriceAtJoin,
    c.ruleFailed,
    policy.groupBuyWithdrawBeforeClose ? c.ruleWithdrawAllowed : c.ruleWithdrawDenied,
    policy.buyerCancelUntil === "before_shipping" ? c.ruleCancelBeforeShipping : c.ruleCancelBeforeProcessing,
  ];
}
