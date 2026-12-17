import { parsePaymentPolicy, type PaymentPolicy } from "../domain/payment-policy";
import { isProductionEnv, type AppEnv } from "../lib/env.schema";

export type PaymentsStatus =
  | { enabled: true; policy: PaymentPolicy; provider: "test"; webhookSecret: string }
  | { enabled: false; reason: string };

/**
 * Are orders and payments available? ALL of these must hold:
 *  - a provider is configured (only the sandbox "test" provider exists; never in production),
 *  - a webhook secret is set,
 *  - the policy parses and is complete,
 *  - in deployed environments the owner has explicitly approved the policy (PAYMENT_POLICY_APPROVED=true).
 * Otherwise the site stays in "interest only" mode and says so.
 */
export function getPaymentsStatus(env: AppEnv): PaymentsStatus {
  if (!env.PAYMENT_PROVIDER) return { enabled: false, reason: "no_provider" };
  if (env.PAYMENT_PROVIDER === "test" && isProductionEnv(env)) return { enabled: false, reason: "test_provider_forbidden_in_production" };
  if (!env.PAYMENT_WEBHOOK_SECRET) return { enabled: false, reason: "no_webhook_secret" };

  const parsed = parsePaymentPolicy(env.PAYMENT_POLICY_JSON);
  if (!parsed.ok) return { enabled: false, reason: `policy_invalid: ${parsed.error}` };

  const deployed = env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "production" || isProductionEnv(env);
  if (deployed && !env.PAYMENT_POLICY_APPROVED) return { enabled: false, reason: "policy_not_approved" };

  return { enabled: true, policy: parsed.policy, provider: env.PAYMENT_PROVIDER, webhookSecret: env.PAYMENT_WEBHOOK_SECRET };
}
