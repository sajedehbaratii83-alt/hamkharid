import { describe, expect, it } from "vitest";
import { createAuthService } from "./service";
import { MemoryAuditSink, MemoryAuthStore, MemoryRateLimiter, RecordingSmsProvider } from "./memory";
import { defineAuthServiceTests, FakeClock, type AuthHarness } from "./service.suite";

const SECRET = "test-secret-".padEnd(40, "x");

async function memoryHarness(): Promise<AuthHarness> {
  const store = new MemoryAuthStore();
  const audit = new MemoryAuditSink();
  const sms = new RecordingSmsProvider();
  const clock = new FakeClock();
  const service = createAuthService({
    store,
    limiter: new MemoryRateLimiter(),
    sms,
    audit,
    secret: SECRET,
    now: clock.now,
  });
  return {
    service,
    store,
    sms,
    clock,
    async suspendUser(phone) {
      store.setUserStatus(phone, "suspended");
    },
    async latestCodeHash(phone) {
      return (await store.getLatestChallenge(phone))?.codeHash ?? null;
    },
    async auditActions() {
      return audit.events.map((e) => e.action);
    },
  };
}

defineAuthServiceTests("in-memory", memoryHarness);

describe("auth service (extra)", () => {
  it("exposes the dev code only when explicitly enabled", async () => {
    const sms = new RecordingSmsProvider();
    const clock = new FakeClock();
    const service = createAuthService({
      store: new MemoryAuthStore(),
      limiter: new MemoryRateLimiter(),
      sms,
      audit: new MemoryAuditSink(),
      secret: SECRET,
      now: clock.now,
      exposeDevCode: true,
    });
    const result = await service.requestOtp({ phone: "09123456789", ip: "203.0.113.9" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.devCode).toBe(sms.lastCode());
  });

  it("refuses to start with a short secret", () => {
    expect(() =>
      createAuthService({
        store: new MemoryAuthStore(),
        limiter: new MemoryRateLimiter(),
        sms: new RecordingSmsProvider(),
        audit: new MemoryAuditSink(),
        secret: "short",
      }),
    ).toThrow();
  });

  it("an audit failure never breaks login", async () => {
    const clock = new FakeClock();
    const sms = new RecordingSmsProvider();
    const service = createAuthService({
      store: new MemoryAuthStore(),
      limiter: new MemoryRateLimiter(),
      sms,
      audit: {
        async record() {
          throw new Error("audit down");
        },
      },
      secret: SECRET,
      now: clock.now,
    });
    await service.requestOtp({ phone: "09123456789", ip: "203.0.113.9" });
    const result = await service.verifyOtp({ phone: "09123456789", code: sms.lastCode() as string, ip: "203.0.113.9" });
    expect(result.ok).toBe(true);
  });
});
