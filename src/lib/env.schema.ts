import { z } from "zod";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

/** Treat an empty string (e.g. `DATABASE_URL=`) as "not set". */
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
  APP_URL: z.string().url().default("http://localhost:3000"),
  ENABLE_MOCK_SMS: flag,
  /**
   * PUBLIC DEMO ONLY (class presentation). Treats the deployment as non-production, so mock SMS, the fake payment
   * gateway and demo data work on the main domain. Anyone can log in with any number. Remove before real users.
   */
  DEMO_MODE: flag,
  ALLOW_MOCK_SMS_IN_PREVIEW: flag,

  // Database (Phase 2). Use the pooled URL for the app and the unpooled one for migrations.
  DATABASE_URL: optional(z.string().regex(/^postgres(ql)?:\/\//, "must start with postgres:// or postgresql://")),
  DATABASE_URL_UNPOOLED: optional(z.string().regex(/^postgres(ql)?:\/\//, "must start with postgres:// or postgresql://")),

  // Keys OTP hashes and hashed identifiers. Generate: openssl rand -base64 48
  OTP_HASH_SECRET: optional(z.string().min(32, "must be at least 32 characters")),

  // Payments (Phase 5). Disabled unless provider, secret AND a valid policy are all configured.
  PAYMENT_PROVIDER: optional(z.enum(["test"])),
  PAYMENT_WEBHOOK_SECRET: optional(z.string().min(32, "must be at least 32 characters")),
  PAYMENT_POLICY_JSON: optional(z.string().max(4000)),
  /** Must be "true" in preview/production before payments can be enabled (owner has approved the policy). */
  PAYMENT_POLICY_APPROVED: flag,
  ALLOW_TEST_PAYMENTS_IN_PREVIEW: flag,

  // Product image storage (Phase 6, Vercel Blob). Without it the seller form simply has no image upload.
  BLOB_READ_WRITE_TOKEN: optional(z.string().min(20, "must be at least 20 characters")),

  // Content-Security-Policy (Phase 7): report-only by default; set "enforce" after the browser console shows no violations.
  CSP_MODE: optional(z.enum(["off", "report-only", "enforce"])),

  // Protects /api/cron/* (Vercel Cron sends it as a Bearer token).
  CRON_SECRET: optional(z.string().min(16, "must be at least 16 characters")),
});

export type AppEnv = z.infer<typeof schema>;

/**
 * Validate environment variables. Pure function (easy to unit test).
 * Throws with a clear message when configuration is unsafe or invalid.
 */
export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  const env = schema.parse(source);

  // On Vercel, preview builds also have NODE_ENV=production, so VERCEL_ENV decides.
  const isProduction = isProductionEnv(env);
  const isPreview = env.VERCEL_ENV === "preview";

  if (env.ENABLE_MOCK_SMS) {
    if (isProduction) {
      throw new Error("ENABLE_MOCK_SMS must never be true in production.");
    }
    if (isPreview && !env.ALLOW_MOCK_SMS_IN_PREVIEW) {
      throw new Error(
        "ENABLE_MOCK_SMS is blocked in preview unless ALLOW_MOCK_SMS_IN_PREVIEW=true.",
      );
    }
  }

  // The TEST payment provider must never run in production (it fakes money).
  if (env.PAYMENT_PROVIDER === "test") {
    if (isProduction) throw new Error("PAYMENT_PROVIDER=test must never be used in production.");
    if (isPreview && !env.ALLOW_TEST_PAYMENTS_IN_PREVIEW) {
      throw new Error("PAYMENT_PROVIDER=test is blocked in preview unless ALLOW_TEST_PAYMENTS_IN_PREVIEW=true.");
    }
  }

  // A deployed Vercel environment without these can never work: fail at startup, not at first login.
  if (env.DEMO_MODE || isProduction || isPreview) {
    const missing = (["DATABASE_URL", "OTP_HASH_SECRET"] as const).filter((key) => !env[key]);
    if (missing.length > 0) {
      throw new Error(`Missing required environment variable(s) for a deployed environment: ${missing.join(", ")}`);
    }
  }

  return env;
}

/** True when mock SMS is on AND the environment is not production-like. Defense in depth. */
export function isMockSmsActive(env: AppEnv): boolean {
  if (!env.ENABLE_MOCK_SMS) return false;
  return !isProductionEnv(env);
}

/** True for Vercel production (or NODE_ENV=production when not on Vercel). */
export function isProductionEnv(env: Pick<AppEnv, "VERCEL_ENV" | "NODE_ENV"> & { DEMO_MODE?: boolean }): boolean {
  if (env.DEMO_MODE) return false;
  return env.VERCEL_ENV ? env.VERCEL_ENV === "production" : env.NODE_ENV === "production";
}
