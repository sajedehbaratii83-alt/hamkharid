import { randomUUID } from "node:crypto";
import { normalizeDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import { normalizeIranMobile } from "@/lib/phone";
import { defaultAuthConfig, type AuthConfig } from "./config";
import { generateOtp, hashIdentifier, hashOtp, otpMatches } from "./otp";
import type { AuditEvent, AuditSink, AuthStore, RateLimiter, SmsProvider, UserRecord } from "./ports";
import { generateSessionToken, hashSessionToken, isWellFormedToken } from "./tokens";

export interface AuthServiceDeps {
  store: AuthStore;
  limiter: RateLimiter;
  sms: SmsProvider;
  audit: AuditSink;
  /** Server secret (>= 32 chars) used to key OTP and identifier hashes. */
  secret: string;
  now?: () => Date;
  /** Development only: return the OTP in the result so it can be shown in a dev panel. */
  exposeDevCode?: boolean;
  config?: Partial<AuthConfig>;
  generateCode?: () => string;
  newId?: () => string;
}

export type RequestOtpResult =
  | { ok: true; resendAfterSec: number; expiresInSec: number; devCode?: string }
  | { ok: false; code: "invalid_phone" | "rate_limited" | "cooldown" | "send_failed"; retryAfterSec?: number };

export type VerifyOtpResult =
  | { ok: true; token: string; expiresAt: Date; user: UserRecord; created: boolean }
  | {
      ok: false;
      code: "invalid_phone" | "invalid_code" | "too_many_attempts" | "rate_limited" | "account_unavailable";
      retryAfterSec?: number;
    };

export interface AuthenticatedSession {
  sessionId: string;
  user: UserRecord;
}

export type AuthService = ReturnType<typeof createAuthService>;

const addSeconds = (date: Date, seconds: number) => new Date(date.getTime() + seconds * 1000);

export function createAuthService(deps: AuthServiceDeps) {
  const { store, limiter, sms, audit, secret } = deps;
  if (secret.length < 32) throw new Error("Auth secret must be at least 32 characters.");

  const cfg: AuthConfig = { ...defaultAuthConfig, ...deps.config };
  const now = deps.now ?? (() => new Date());
  const newId = deps.newId ?? randomUUID;
  const generateCode = deps.generateCode ?? generateOtp;

  async function safeAudit(event: AuditEvent): Promise<void> {
    // Auditing must never break login. Never put OTPs, tokens or raw phones in metadata.
    try {
      await audit.record(event);
    } catch (error) {
      console.error("[auth] audit write failed:", error instanceof Error ? error.name : "unknown");
    }
  }

  /** Step 1: send a one-time code. The same flow serves login and sign-up. */
  async function requestOtp(input: { phone: string; ip: string }): Promise<RequestOtpResult> {
    const phone = normalizeIranMobile(input.phone);
    if (!phone) return { ok: false, code: "invalid_phone" };

    const t = now();
    const ipHash = hashIdentifier(secret, "ip", input.ip);
    const phoneKey = hashIdentifier(secret, "phone", phone);

    const ipHit = await limiter.hit(
      `otp_req:ip:${ipHash}`,
      { limit: cfg.requestsPerIpPerHour, windowSec: 3600 },
      t,
    );
    if (!ipHit.allowed) return { ok: false, code: "rate_limited", retryAfterSec: ipHit.retryAfterSec };

    const phoneHit = await limiter.hit(
      `otp_req:phone:${phoneKey}`,
      { limit: cfg.requestsPerPhonePerHour, windowSec: 3600 },
      t,
    );
    if (!phoneHit.allowed) return { ok: false, code: "rate_limited", retryAfterSec: phoneHit.retryAfterSec };

    // Cooldown is measured from the previous challenge, which exists for ANY phone,
    // so this reveals nothing about whether the number is registered.
    const latest = await store.getLatestChallenge(phone);
    if (latest) {
      const elapsed = (t.getTime() - latest.createdAt.getTime()) / 1000;
      if (elapsed < cfg.resendCooldownSec) {
        return { ok: false, code: "cooldown", retryAfterSec: Math.ceil(cfg.resendCooldownSec - elapsed) };
      }
    }

    await store.invalidateOpenChallenges(phone, t);

    const id = newId();
    const code = generateCode();
    await store.createChallenge({
      id,
      phoneE164: phone,
      codeHash: hashOtp(secret, id, phone, code),
      maxAttempts: cfg.maxVerifyAttemptsPerChallenge,
      expiresAt: addSeconds(t, cfg.otpTtlSec),
      createdAt: t,
      ipHash,
    });

    let sent = false;
    try {
      sent = (await sms.send({ to: phone, text: `${fa.auth.smsPrefix} ${code}\n${fa.auth.smsSuffix}` })).ok;
    } catch {
      sent = false;
    }

    if (!sent) {
      await store.consumeChallenge(id, now());
      await safeAudit({ action: "auth.otp_send_failed", at: now(), ipHash, metadata: { phoneKey: phoneKey.slice(0, 12) } });
      return { ok: false, code: "send_failed" };
    }

    await safeAudit({ action: "auth.otp_requested", at: now(), ipHash, metadata: { phoneKey: phoneKey.slice(0, 12) } });

    return {
      ok: true,
      resendAfterSec: cfg.resendCooldownSec,
      expiresInSec: cfg.otpTtlSec,
      ...(deps.exposeDevCode ? { devCode: code } : {}),
    };
  }

  /** Step 2: verify the code, create/find the user and issue a NEW session (rotation). */
  async function verifyOtp(input: {
    phone: string;
    code: string;
    ip: string;
    userAgent?: string | null;
    /** Session token the browser already had, if any. It is revoked (rotation). */
    existingSessionToken?: string | null;
  }): Promise<VerifyOtpResult> {
    const phone = normalizeIranMobile(input.phone);
    if (!phone) return { ok: false, code: "invalid_phone" };

    const code = normalizeDigits(input.code).replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) return { ok: false, code: "invalid_code" };

    const t = now();
    const ipHash = hashIdentifier(secret, "ip", input.ip);
    const phoneKey = hashIdentifier(secret, "phone", phone);

    const ipHit = await limiter.hit(
      `otp_verify:ip:${ipHash}`,
      { limit: cfg.verifyPerIpPer15Min, windowSec: 900 },
      t,
    );
    if (!ipHit.allowed) return { ok: false, code: "rate_limited", retryAfterSec: ipHit.retryAfterSec };

    const phoneHit = await limiter.hit(
      `otp_verify:phone:${phoneKey}`,
      { limit: cfg.verifyPerPhonePer15Min, windowSec: 900 },
      t,
    );
    if (!phoneHit.allowed) return { ok: false, code: "rate_limited", retryAfterSec: phoneHit.retryAfterSec };

    // Wrong / expired / missing / already used all look the same to the caller.
    const challenge = await store.getLatestChallenge(phone);
    if (!challenge || challenge.consumedAt || challenge.expiresAt.getTime() <= t.getTime()) {
      return { ok: false, code: "invalid_code" };
    }
    if (challenge.attempts >= challenge.maxAttempts) return { ok: false, code: "too_many_attempts" };

    // Count the attempt BEFORE comparing, atomically, so parallel guesses cannot exceed the limit.
    const attempted = await store.registerAttempt(challenge.id, t);
    if (!attempted) return { ok: false, code: "invalid_code" };

    if (!otpMatches(attempted.codeHash, secret, attempted.id, phone, code)) {
      await safeAudit({ action: "auth.otp_failed", at: now(), ipHash, metadata: { phoneKey: phoneKey.slice(0, 12), attempts: attempted.attempts } });
      return {
        ok: false,
        code: attempted.attempts >= attempted.maxAttempts ? "too_many_attempts" : "invalid_code",
      };
    }

    // Single use: only one concurrent caller can win this.
    if (!(await store.consumeChallenge(attempted.id, t))) return { ok: false, code: "invalid_code" };

    const { user, created } = await store.upsertUserByPhone(phone, t);
    if (user.status !== "active") {
      await safeAudit({ action: "auth.login_blocked", at: now(), actorUserId: user.id, ipHash });
      return { ok: false, code: "account_unavailable" };
    }

    // Rotation: a brand-new token every time; the previous one (if any) is revoked.
    if (input.existingSessionToken && isWellFormedToken(input.existingSessionToken)) {
      await store.revokeSessionByTokenHash(hashSessionToken(input.existingSessionToken), t, "rotated");
    }

    const token = generateSessionToken();
    const idleExpiresAt = addSeconds(t, cfg.sessionIdleSec);
    const absoluteExpiresAt = addSeconds(t, cfg.sessionAbsoluteSec);
    await store.createSession({
      id: newId(),
      userId: user.id,
      tokenHash: hashSessionToken(token),
      createdAt: t,
      idleExpiresAt,
      absoluteExpiresAt,
      ipHash,
      userAgent: input.userAgent ? input.userAgent.slice(0, 200) : null,
    });

    await safeAudit({
      action: created ? "auth.register" : "auth.login",
      at: now(),
      actorUserId: user.id,
      entityType: "user",
      entityId: user.id,
      ipHash,
    });

    return { ok: true, token, expiresAt: absoluteExpiresAt, user, created };
  }

  /** Resolve a session cookie value to a user, or null. Slides the idle timeout. */
  async function validateSession(token: string): Promise<AuthenticatedSession | null> {
    if (!isWellFormedToken(token)) return null;
    const found = await store.findSessionWithUser(hashSessionToken(token));
    if (!found) return null;

    const { session, user } = found;
    const t = now();
    if (
      session.revokedAt ||
      t.getTime() >= session.idleExpiresAt.getTime() ||
      t.getTime() >= session.absoluteExpiresAt.getTime() ||
      user.status !== "active"
    ) {
      return null;
    }

    if (t.getTime() - session.lastSeenAt.getTime() >= cfg.sessionTouchIntervalSec * 1000) {
      const slid = addSeconds(t, cfg.sessionIdleSec);
      const idle = slid.getTime() > session.absoluteExpiresAt.getTime() ? session.absoluteExpiresAt : slid;
      await store.touchSession(session.id, t, idle);
    }
    return { sessionId: session.id, user };
  }

  async function logout(token: string): Promise<void> {
    if (!isWellFormedToken(token)) return;
    const t = now();
    const revoked = await store.revokeSessionByTokenHash(hashSessionToken(token), t, "logout");
    if (revoked) await safeAudit({ action: "auth.logout", at: t });
  }

  /** Sign out everywhere, optionally keeping the current session. */
  async function logoutAll(userId: string, keepSessionId?: string): Promise<number> {
    const t = now();
    const count = await store.revokeAllUserSessions(userId, t, "logout_all", keepSessionId);
    await safeAudit({ action: "auth.logout_all", at: t, actorUserId: userId, metadata: { count } });
    return count;
  }

  return { requestOtp, verifyOtp, validateSession, logout, logoutAll, config: cfg };
}
