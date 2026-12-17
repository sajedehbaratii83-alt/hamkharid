/**
 * PaymentPolicy: every money-related business rule that still needs the OWNER's approval.
 *
 * Nothing here has a hidden default. The policy comes from the PAYMENT_POLICY_JSON environment
 * variable; if it is missing or invalid, orders and payments stay DISABLED and the site behaves
 * like Phase 4 (interest only). Options that are not implemented yet are rejected explicitly
 * instead of being silently approximated.
 */
import { z } from "zod";

export const PAYMENT_TIMINGS = ["pay_on_join", "pay_after_threshold", "authorize_then_capture"] as const;
export const PRICE_RULES = ["final_tier_for_all", "price_at_join"] as const;
export const CANCEL_WINDOWS = ["before_processing", "before_shipping"] as const;

export const paymentPolicySchema = z.object({
  /** When does a group-buy participant pay? (Owner decision Q1) */
  groupBuyPaymentTiming: z.enum(PAYMENT_TIMINGS).refine((v) => v === "pay_on_join", {
    message: "Only 'pay_on_join' is implemented. The other timings need a decision and gateway support.",
  }),
  /** Does everybody get the final (cheapest reached) tier price, or the price at the time of joining? (Q9) */
  groupBuyPriceRule: z.enum(PRICE_RULES),
  /** What happens when the threshold is not reached? (Q2) Only a full refund is implemented. */
  groupBuyFailedThreshold: z.literal("refund_all"),
  /** May a participant withdraw (full refund) while the group is still open? */
  groupBuyWithdrawBeforeClose: z.boolean(),
  /** Until when may a buyer cancel a paid order (full refund)? */
  buyerCancelUntil: z.enum(CANCEL_WINDOWS),
  /** Unpaid orders expire after this many minutes. */
  orderPaymentWindowMinutes: z.number().int().min(5).max(24 * 60),
  /** After the buyer confirms delivery, the order completes after this many days (0 = immediately). */
  completionGraceDays: z.number().int().min(0).max(30),
});

export type PaymentPolicy = z.infer<typeof paymentPolicySchema>;

export type PolicyParseResult = { ok: true; policy: PaymentPolicy } | { ok: false; error: string };

/** Parse the policy from its JSON text. Never throws. */
export function parsePaymentPolicy(json: string | undefined): PolicyParseResult {
  if (!json || json.trim() === "") return { ok: false, error: "PAYMENT_POLICY_JSON is not set" };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "PAYMENT_POLICY_JSON is not valid JSON" };
  }
  const result = paymentPolicySchema.strict().safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    return { ok: false, error: `${first?.path.join(".") || "policy"}: ${first?.message ?? "invalid"}` };
  }
  return { ok: true, policy: result.data };
}
