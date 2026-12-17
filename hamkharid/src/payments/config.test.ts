import { describe, expect, it } from "vitest";
import { parseEnv } from "../lib/env.schema";
import { getPaymentsStatus } from "./config";

const policy = JSON.stringify({
  groupBuyPaymentTiming: "pay_on_join",
  groupBuyPriceRule: "final_tier_for_all",
  groupBuyFailedThreshold: "refund_all",
  groupBuyWithdrawBeforeClose: true,
  buyerCancelUntil: "before_shipping",
  orderPaymentWindowMinutes: 30,
  completionGraceDays: 0,
});
const dev = { NODE_ENV: "development", PAYMENT_PROVIDER: "test", PAYMENT_WEBHOOK_SECRET: "w".repeat(32), PAYMENT_POLICY_JSON: policy };

describe("getPaymentsStatus", () => {
  it("is OFF by default (nothing configured)", () => {
    expect(getPaymentsStatus(parseEnv({}))).toEqual({ enabled: false, reason: "no_provider" });
  });

  it("is ON in development when provider, secret and a valid policy are set", () => {
    const status = getPaymentsStatus(parseEnv(dev));
    expect(status.enabled).toBe(true);
    if (status.enabled) expect(status.policy.groupBuyPriceRule).toBe("final_tier_for_all");
  });

  it("stays OFF without a webhook secret or with a missing/invalid policy", () => {
    expect(getPaymentsStatus(parseEnv({ ...dev, PAYMENT_WEBHOOK_SECRET: "" }))).toEqual({ enabled: false, reason: "no_webhook_secret" });
    const noPolicy = getPaymentsStatus(parseEnv({ ...dev, PAYMENT_POLICY_JSON: "" }));
    expect(noPolicy.enabled).toBe(false);
    const bad = getPaymentsStatus(parseEnv({ ...dev, PAYMENT_POLICY_JSON: '{"groupBuyPaymentTiming":"pay_after_threshold"}' }));
    expect(bad.enabled).toBe(false);
  });

  it("a preview needs explicit owner approval of the policy", () => {
    const preview = {
      ...dev,
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      ALLOW_TEST_PAYMENTS_IN_PREVIEW: "true",
      DATABASE_URL: "postgres://u:p@host/db",
      OTP_HASH_SECRET: "s".repeat(32),
    };
    expect(getPaymentsStatus(parseEnv(preview))).toEqual({ enabled: false, reason: "policy_not_approved" });
    expect(getPaymentsStatus(parseEnv({ ...preview, PAYMENT_POLICY_APPROVED: "true" })).enabled).toBe(true);
  });

  it("can never be enabled in production while only the test provider exists", () => {
    // parseEnv itself refuses to start; the status function is a second, independent guard.
    const env = { ...parseEnv({}), VERCEL_ENV: "production" as const, NODE_ENV: "production" as const, PAYMENT_PROVIDER: "test" as const, PAYMENT_WEBHOOK_SECRET: "w".repeat(32), PAYMENT_POLICY_JSON: policy, PAYMENT_POLICY_APPROVED: true };
    expect(getPaymentsStatus(env)).toEqual({ enabled: false, reason: "test_provider_forbidden_in_production" });
  });
});
