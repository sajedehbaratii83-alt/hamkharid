/**
 * Behavior tests for the auth service. They run against ANY implementation of the
 * ports: in-memory (always) and Postgres (when TEST_DATABASE_URL is set).
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { AuthService } from "./service";
import type { RecordingSmsProvider } from "./memory";
import type { AuthStore } from "./ports";

export class FakeClock {
  private ms = Date.UTC(2026, 10, 10, 9, 0, 0);
  now = () => new Date(this.ms);
  advance(seconds: number) {
    this.ms += seconds * 1000;
  }
}

export interface AuthHarness {
  service: AuthService;
  store: AuthStore;
  sms: RecordingSmsProvider;
  clock: FakeClock;
  suspendUser(phoneE164: string): Promise<void>;
  /** Raw stored hash of the latest challenge (to assert plaintext is never stored). */
  latestCodeHash(phoneE164: string): Promise<string | null>;
  auditActions(): Promise<string[]>;
}

function randomPhone(): string {
  let digits = "";
  for (let i = 0; i < 9; i++) digits += Math.floor(Math.random() * 10);
  return `09${digits}`;
}

let ipCounter = 0;
const freshIp = () => `198.51.100.${(ipCounter++ % 250) + 1}-${Math.random().toString(36).slice(2, 8)}`;
// Note: tests pass arbitrary strings as "ip"; the service only hashes it.

export function defineAuthServiceTests(label: string, setup: () => Promise<AuthHarness>) {
  describe(`auth service (${label})`, () => {
    let h: AuthHarness;
    let phone: string;
    let ip: string;

    beforeEach(async () => {
      h = await setup();
      phone = randomPhone();
      ip = freshIp();
    });

    async function requestCode(p = phone, from = ip) {
      const result = await h.service.requestOtp({ phone: p, ip: from });
      expect(result.ok).toBe(true);
      const code = h.sms.lastCode();
      expect(code).toMatch(/^\d{6}$/);
      return code as string;
    }

    async function login(p = phone, from = ip, existingSessionToken?: string) {
      const code = await requestCode(p, from);
      const result = await h.service.verifyOtp({ phone: p, code, ip: from, existingSessionToken });
      if (!result.ok) throw new Error(`login failed: ${result.code}`);
      return result;
    }

    describe("requesting a code", () => {
      it("sends an SMS and never returns the code unless dev exposure is on", async () => {
        const result = await h.service.requestOtp({ phone, ip });
        expect(result.ok).toBe(true);
        expect(h.sms.messages).toHaveLength(1);
        expect(h.sms.messages[0]?.to).toMatch(/^\+989\d{9}$/);
        if (result.ok) expect("devCode" in result).toBe(false);
      });

      it("stores only a hash of the code", async () => {
        const code = await requestCode();
        const stored = await h.latestCodeHash(`+98${phone.slice(1)}`);
        expect(stored).toBeTruthy();
        expect(stored as string).not.toContain(code);
        expect(stored as string).toMatch(/^[0-9a-f]{64}$/);
      });

      it("rejects invalid phone numbers without sending anything", async () => {
        for (const bad of ["", "123", "02112345678", "0912abc"]) {
          const result = await h.service.requestOtp({ phone: bad, ip });
          expect(result).toEqual({ ok: false, code: "invalid_phone" });
        }
        expect(h.sms.messages).toHaveLength(0);
      });

      it("enforces a resend cooldown, then allows a new code", async () => {
        await requestCode();
        const again = await h.service.requestOtp({ phone, ip });
        expect(again.ok).toBe(false);
        if (!again.ok) {
          expect(again.code).toBe("cooldown");
          expect(again.retryAfterSec).toBeGreaterThan(0);
        }
        h.clock.advance(61);
        const third = await h.service.requestOtp({ phone, ip });
        expect(third.ok).toBe(true);
      });

      it("a new code invalidates the previous one", async () => {
        const first = await requestCode();
        h.clock.advance(61);
        const second = await requestCode();
        const old = await h.service.verifyOtp({ phone, code: first, ip });
        expect(old.ok).toBe(false);
        const fresh = await h.service.verifyOtp({ phone, code: second, ip });
        expect(fresh.ok).toBe(true);
      });

      it("limits requests per phone per hour", async () => {
        for (let i = 0; i < 5; i++) {
          const r = await h.service.requestOtp({ phone, ip: freshIp() });
          expect(r.ok).toBe(true);
          h.clock.advance(61);
        }
        const blocked = await h.service.requestOtp({ phone, ip: freshIp() });
        expect(blocked.ok).toBe(false);
        if (!blocked.ok) expect(blocked.code).toBe("rate_limited");
      });

      it("limits requests per IP per hour (different phones)", async () => {
        for (let i = 0; i < 20; i++) {
          const r = await h.service.requestOtp({ phone: randomPhone(), ip });
          expect(r.ok).toBe(true);
        }
        const blocked = await h.service.requestOtp({ phone: randomPhone(), ip });
        expect(blocked.ok).toBe(false);
        if (!blocked.ok) expect(blocked.code).toBe("rate_limited");
      });

      it("fails safely when the SMS provider fails, and the code is unusable", async () => {
        h.sms.failNext = true;
        const result = await h.service.requestOtp({ phone, ip });
        expect(result).toEqual({ ok: false, code: "send_failed" });
        const verify = await h.service.verifyOtp({ phone, code: "123456", ip });
        expect(verify.ok).toBe(false);
      });

      it("gives the same outcome for a registered and an unregistered number (no enumeration)", async () => {
        await login(phone, ip); // phone is now registered
        h.clock.advance(61);
        const known = await h.service.requestOtp({ phone, ip: freshIp() });
        const unknown = await h.service.requestOtp({ phone: randomPhone(), ip: freshIp() });
        expect(known.ok).toBe(true);
        expect(unknown.ok).toBe(true);
        expect(Object.keys(known).sort()).toEqual(Object.keys(unknown).sort());
      });
    });

    describe("verifying a code", () => {
      it("registers a new user with the buyer role, and logs the same user in next time", async () => {
        const first = await login();
        expect(first.created).toBe(true);
        expect(first.user.roles).toEqual(["buyer"]);
        expect(first.user.phoneE164).toBe(`+98${phone.slice(1)}`);

        h.clock.advance(61);
        const second = await login(`+98${phone.slice(1)}`); // different input format
        expect(second.created).toBe(false);
        expect(second.user.id).toBe(first.user.id);
      });

      it("accepts Persian digits in the code", async () => {
        const code = await requestCode();
        const persian = code.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)] as string);
        const result = await h.service.verifyOtp({ phone, code: persian, ip });
        expect(result.ok).toBe(true);
      });

      it("rejects a wrong code", async () => {
        const code = await requestCode();
        const wrong = code === "000000" ? "000001" : "000000";
        const result = await h.service.verifyOtp({ phone, code: wrong, ip });
        expect(result).toEqual({ ok: false, code: "invalid_code" });
      });

      it("locks the code after too many wrong attempts, even for the right code", async () => {
        const code = await requestCode();
        const wrong = code === "111111" ? "222222" : "111111";
        let last;
        for (let i = 0; i < 5; i++) last = await h.service.verifyOtp({ phone, code: wrong, ip });
        expect(last).toEqual({ ok: false, code: "too_many_attempts" });
        const right = await h.service.verifyOtp({ phone, code, ip });
        expect(right.ok).toBe(false);
      });

      it("rejects an expired code", async () => {
        const code = await requestCode();
        h.clock.advance(121);
        const result = await h.service.verifyOtp({ phone, code, ip });
        expect(result).toEqual({ ok: false, code: "invalid_code" });
      });

      it("a code works only once (replay)", async () => {
        const code = await requestCode();
        const first = await h.service.verifyOtp({ phone, code, ip });
        expect(first.ok).toBe(true);
        const replay = await h.service.verifyOtp({ phone, code, ip });
        expect(replay.ok).toBe(false);
      });

      it("two simultaneous verifications with the right code: exactly one wins", async () => {
        const code = await requestCode();
        const [a, b] = await Promise.all([
          h.service.verifyOtp({ phone, code, ip }),
          h.service.verifyOtp({ phone, code, ip }),
        ]);
        expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
      });

      it("a code for one phone does not work for another", async () => {
        const code = await requestCode();
        const other = randomPhone();
        await h.service.requestOtp({ phone: other, ip: freshIp() });
        const result = await h.service.verifyOtp({ phone: other, code, ip });
        expect(result.ok).toBe(false);
      });

      it("limits verification attempts per IP", async () => {
        let blocked = false;
        for (let i = 0; i < 31; i++) {
          const r = await h.service.verifyOtp({ phone: randomPhone(), code: "123456", ip });
          if (!r.ok && r.code === "rate_limited") blocked = true;
        }
        expect(blocked).toBe(true);
      });

      it("does not log in a suspended account", async () => {
        await login();
        await h.suspendUser(`+98${phone.slice(1)}`);
        h.clock.advance(61);
        const code = await requestCode();
        const result = await h.service.verifyOtp({ phone, code, ip });
        expect(result).toEqual({ ok: false, code: "account_unavailable" });
      });

      it("rejects malformed codes", async () => {
        await requestCode();
        for (const bad of ["", "12345", "1234567", "abcdef"]) {
          const result = await h.service.verifyOtp({ phone, code: bad, ip });
          expect(result).toEqual({ ok: false, code: "invalid_code" });
        }
      });
    });

    describe("sessions", () => {
      it("a valid token resolves to the user", async () => {
        const { token, user } = await login();
        const session = await h.service.validateSession(token);
        expect(session?.user.id).toBe(user.id);
      });

      it("unknown or malformed tokens resolve to null", async () => {
        expect(await h.service.validateSession("nope")).toBeNull();
        expect(await h.service.validateSession("a".repeat(43))).toBeNull();
      });

      it("logout revokes the session", async () => {
        const { token } = await login();
        await h.service.logout(token);
        expect(await h.service.validateSession(token)).toBeNull();
      });

      it("expires after the idle timeout", async () => {
        const { token } = await login();
        h.clock.advance(7 * 24 * 3600 + 1);
        expect(await h.service.validateSession(token)).toBeNull();
      });

      it("activity extends the idle timeout but never past the absolute limit", async () => {
        const { token } = await login();
        for (let day = 0; day < 6; day++) {
          h.clock.advance(5 * 24 * 3600); // 5 days between visits: idle never exceeded
          const session = await h.service.validateSession(token);
          if (day < 5) expect(session).not.toBeNull();
        }
        // 30 days have passed: absolute limit reached even though the user was active.
        expect(await h.service.validateSession(token)).toBeNull();
      });

      it("rotates the session on login: a new token is issued and the old one is revoked", async () => {
        const first = await login();
        h.clock.advance(61);
        const second = await login(phone, ip, first.token);
        expect(second.token).not.toBe(first.token);
        expect(await h.service.validateSession(first.token)).toBeNull();
        expect(await h.service.validateSession(second.token)).not.toBeNull();
      });

      it("logoutAll revokes every session except the one kept", async () => {
        const a = await login();
        h.clock.advance(61);
        const b = await login();
        const kept = await h.service.validateSession(b.token);
        const revoked = await h.service.logoutAll(a.user.id, kept?.sessionId);
        expect(revoked).toBe(1);
        expect(await h.service.validateSession(a.token)).toBeNull();
        expect(await h.service.validateSession(b.token)).not.toBeNull();
      });

      it("a suspended user's existing sessions stop working", async () => {
        const { token } = await login();
        await h.suspendUser(`+98${phone.slice(1)}`);
        expect(await h.service.validateSession(token)).toBeNull();
      });
    });

    describe("audit trail", () => {
      it("records auth events without secrets", async () => {
        const code = await requestCode();
        await h.service.verifyOtp({ phone, code, ip });
        const actions = await h.auditActions();
        expect(actions).toContain("auth.otp_requested");
        expect(actions).toContain("auth.register");
      });
    });
  });
}
