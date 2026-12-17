import "server-only";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { isMockSmsActive } from "@/lib/env.schema";
import { createAuthService, type AuthService } from "./service";
import { createPgAuditSink, createPgAuthStore, createPgRateLimiter } from "./pg-store";
import type { AuthStore, SmsProvider } from "./ports";
import { MockSmsProvider } from "./sms/mock";
import { NotConfiguredSmsProvider } from "./sms/not-configured";

export class AuthNotConfiguredError extends Error {
  constructor() {
    super("OTP_HASH_SECRET is not set. See docs/SETUP.md.");
    this.name = "AuthNotConfiguredError";
  }
}

/**
 * Pick the SMS provider. Replace NotConfiguredSmsProvider with a real adapter
 * (implementing SmsProvider) once an SMS vendor is chosen.
 */
function getSmsProvider(): SmsProvider {
  return isMockSmsActive(getEnv()) ? new MockSmsProvider() : new NotConfiguredSmsProvider();
}

let service: AuthService | undefined;

export function getAuthService(): AuthService {
  if (!service) {
    const env = getEnv();
    if (!env.OTP_HASH_SECRET) throw new AuthNotConfiguredError();
    const sql = getDb();
    service = createAuthService({
      store: createPgAuthStore(sql),
      limiter: createPgRateLimiter(sql),
      sms: getSmsProvider(),
      audit: createPgAuditSink(sql),
      secret: env.OTP_HASH_SECRET,
      exposeDevCode: isMockSmsActive(env),
    });
  }
  return service;
}

export function getAuthStore(): AuthStore {
  return createPgAuthStore(getDb());
}
