import { describe, expect, it } from "vitest";
import { isMockSmsActive, isProductionEnv, parseEnv } from "./env.schema";

describe("parseEnv", () => {
  it("applies safe defaults", () => {
    const env = parseEnv({});
    expect(env.ENABLE_MOCK_SMS).toBe(false);
    expect(env.APP_URL).toBe("http://localhost:3000");
  });

  it("allows mock SMS in development", () => {
    const env = parseEnv({ NODE_ENV: "development", ENABLE_MOCK_SMS: "true" });
    expect(env.ENABLE_MOCK_SMS).toBe(true);
  });

  it("refuses mock SMS in production (NODE_ENV)", () => {
    expect(() => parseEnv({ NODE_ENV: "production", ENABLE_MOCK_SMS: "true" })).toThrow();
  });

  it("refuses mock SMS in Vercel production", () => {
    expect(() =>
      parseEnv({ NODE_ENV: "production", VERCEL_ENV: "production", ENABLE_MOCK_SMS: "true" }),
    ).toThrow();
  });

  it("blocks mock SMS in preview unless explicitly allowed", () => {
    const base = {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      ENABLE_MOCK_SMS: "true",
      DATABASE_URL: "postgres://u:p@host/db",
      OTP_HASH_SECRET: "s".repeat(32),
    };
    expect(() => parseEnv(base)).toThrow();
    expect(parseEnv({ ...base, ALLOW_MOCK_SMS_IN_PREVIEW: "true" }).ENABLE_MOCK_SMS).toBe(true);
  });

  it("rejects an invalid APP_URL", () => {
    expect(() => parseEnv({ APP_URL: "not-a-url" })).toThrow();
  });

  const goodDeployed = {
    NODE_ENV: "production",
    DATABASE_URL: "postgres://u:p@host/db",
    OTP_HASH_SECRET: "s".repeat(32),
  };

  it("requires database + OTP secret on Vercel production and preview", () => {
    expect(() => parseEnv({ NODE_ENV: "production", VERCEL_ENV: "production" })).toThrow();
    expect(() => parseEnv({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toThrow();
    expect(parseEnv({ ...goodDeployed, VERCEL_ENV: "production" }).DATABASE_URL).toBeDefined();
    expect(parseEnv({ ...goodDeployed, VERCEL_ENV: "preview" }).DATABASE_URL).toBeDefined();
  });

  it("does not require them for local development", () => {
    const env = parseEnv({ NODE_ENV: "development" });
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it("validates secret length and database URL shape", () => {
    expect(() => parseEnv({ OTP_HASH_SECRET: "too-short" })).toThrow();
    expect(() => parseEnv({ DATABASE_URL: "mysql://x" })).toThrow();
    expect(() => parseEnv({ CRON_SECRET: "short" })).toThrow();
  });

  it("treats empty strings as unset", () => {
    const env = parseEnv({ DATABASE_URL: "", OTP_HASH_SECRET: "", CRON_SECRET: "" });
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.OTP_HASH_SECRET).toBeUndefined();
  });

  it("isMockSmsActive is false whenever the environment is production-like", () => {
    expect(isMockSmsActive(parseEnv({ ENABLE_MOCK_SMS: "true" }))).toBe(true);
    expect(isMockSmsActive(parseEnv({}))).toBe(false);
    const prod = { ...parseEnv({ ...goodDeployed, VERCEL_ENV: "production" }), ENABLE_MOCK_SMS: true };
    expect(isMockSmsActive(prod)).toBe(false);
  });

  it("isProductionEnv follows VERCEL_ENV first, then NODE_ENV", () => {
    expect(isProductionEnv({ VERCEL_ENV: "preview", NODE_ENV: "production" })).toBe(false);
    expect(isProductionEnv({ VERCEL_ENV: "production", NODE_ENV: "production" })).toBe(true);
    expect(isProductionEnv({ VERCEL_ENV: undefined, NODE_ENV: "production" })).toBe(true);
    expect(isProductionEnv({ VERCEL_ENV: undefined, NODE_ENV: "development" })).toBe(false);
  });

  it("never allows the TEST payment provider in production, and gates it in preview", () => {
    const deployed = { DATABASE_URL: "postgres://u:p@host/db", OTP_HASH_SECRET: "s".repeat(32), PAYMENT_PROVIDER: "test" };
    expect(() => parseEnv({ ...deployed, NODE_ENV: "production", VERCEL_ENV: "production" })).toThrow();
    expect(() => parseEnv({ ...deployed, NODE_ENV: "production" })).toThrow();
    expect(() => parseEnv({ ...deployed, NODE_ENV: "production", VERCEL_ENV: "preview" })).toThrow();
    expect(parseEnv({ ...deployed, NODE_ENV: "production", VERCEL_ENV: "preview", ALLOW_TEST_PAYMENTS_IN_PREVIEW: "true" }).PAYMENT_PROVIDER).toBe("test");
    expect(parseEnv({ NODE_ENV: "development", PAYMENT_PROVIDER: "test" }).PAYMENT_PROVIDER).toBe("test");
    expect(() => parseEnv({ PAYMENT_PROVIDER: "zarinpal" })).toThrow(); // unknown providers are rejected
    expect(() => parseEnv({ PAYMENT_WEBHOOK_SECRET: "short" })).toThrow();
  });

  it("treats the image storage token as optional and rejects a too-short one", () => {
    expect(parseEnv({}).BLOB_READ_WRITE_TOKEN).toBeUndefined();
    expect(parseEnv({ BLOB_READ_WRITE_TOKEN: "" }).BLOB_READ_WRITE_TOKEN).toBeUndefined();
    expect(() => parseEnv({ BLOB_READ_WRITE_TOKEN: "short" })).toThrow();
    expect(parseEnv({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_" + "x".repeat(30) }).BLOB_READ_WRITE_TOKEN).toBeTruthy();
  });
});
