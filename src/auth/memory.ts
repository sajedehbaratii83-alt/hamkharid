/**
 * In-memory implementations of the auth ports. Used by unit tests (and handy for
 * understanding the expected semantics of the Postgres implementation).
 */
import { randomUUID } from "node:crypto";
import type {
  AuditEvent,
  AuditSink,
  AuthStore,
  ChallengeRecord,
  NewChallenge,
  NewSession,
  RateLimiter,
  RateLimitResult,
  SessionRecord,
  SmsMessage,
  SmsProvider,
  UserRecord,
} from "./ports";

interface StoredSession extends SessionRecord {
  revokedReason: string | null;
}

export class MemoryAuthStore implements AuthStore {
  challenges: (ChallengeRecord & { ipHash: string })[] = [];
  users: UserRecord[] = [];
  sessions: StoredSession[] = [];

  async getLatestChallenge(phone: string) {
    const list = this.challenges.filter((c) => c.phoneE164 === phone);
    const latest = list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    return latest ? { ...latest } : null;
  }

  async invalidateOpenChallenges(phone: string, now: Date) {
    for (const c of this.challenges) if (c.phoneE164 === phone && !c.consumedAt) c.consumedAt = now;
  }

  async createChallenge(c: NewChallenge) {
    this.challenges.push({ ...c, attempts: 0, consumedAt: null });
  }

  async registerAttempt(id: string, now: Date) {
    const c = this.challenges.find((x) => x.id === id);
    if (!c || c.consumedAt || c.expiresAt.getTime() <= now.getTime() || c.attempts >= c.maxAttempts) return null;
    c.attempts += 1;
    return { ...c };
  }

  async consumeChallenge(id: string, now: Date) {
    const c = this.challenges.find((x) => x.id === id);
    if (!c || c.consumedAt) return false;
    c.consumedAt = now;
    return true;
  }

  async upsertUserByPhone(phone: string, _now: Date) {
    let user = this.users.find((u) => u.phoneE164 === phone);
    const created = !user;
    if (!user) {
      user = { id: randomUUID(), phoneE164: phone, displayName: null, status: "active", roles: ["buyer"] };
      this.users.push(user);
    }
    return { user: { ...user, roles: [...user.roles] }, created };
  }

  async createSession(s: NewSession) {
    this.sessions.push({
      id: s.id,
      userId: s.userId,
      tokenHash: s.tokenHash,
      createdAt: s.createdAt,
      lastSeenAt: s.createdAt,
      idleExpiresAt: s.idleExpiresAt,
      absoluteExpiresAt: s.absoluteExpiresAt,
      revokedAt: null,
      revokedReason: null,
    });
  }

  async findSessionWithUser(tokenHash: string) {
    const session = this.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    const user = this.users.find((u) => u.id === session.userId);
    if (!user) return null;
    return { session: { ...session }, user: { ...user, roles: [...user.roles] } };
  }

  async touchSession(id: string, lastSeenAt: Date, idleExpiresAt: Date) {
    const s = this.sessions.find((x) => x.id === id);
    if (s) {
      s.lastSeenAt = lastSeenAt;
      s.idleExpiresAt = idleExpiresAt;
    }
  }

  async revokeSessionByTokenHash(tokenHash: string, now: Date, reason: string) {
    const s = this.sessions.find((x) => x.tokenHash === tokenHash && !x.revokedAt);
    if (!s) return false;
    s.revokedAt = now;
    s.revokedReason = reason;
    return true;
  }

  async revokeAllUserSessions(userId: string, now: Date, reason: string, except?: string) {
    let count = 0;
    for (const s of this.sessions) {
      if (s.userId === userId && !s.revokedAt && s.id !== except) {
        s.revokedAt = now;
        s.revokedReason = reason;
        count++;
      }
    }
    return count;
  }

  async purgeExpired(now: Date) {
    const day = 24 * 3600 * 1000;
    const before = { c: this.challenges.length, s: this.sessions.length };
    this.challenges = this.challenges.filter((c) => c.expiresAt.getTime() > now.getTime() - day);
    this.sessions = this.sessions.filter(
      (s) => s.absoluteExpiresAt.getTime() > now.getTime() - 7 * day && !(s.revokedAt && s.revokedAt.getTime() < now.getTime() - 7 * day),
    );
    return { challenges: before.c - this.challenges.length, sessions: before.s - this.sessions.length, rateLimits: 0 };
  }

  // --- test helpers ---
  setUserStatus(phone: string, status: UserRecord["status"]) {
    const u = this.users.find((x) => x.phoneE164 === phone);
    if (u) u.status = status;
  }
}

export class MemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, { windowStart: number; count: number }>();

  async hit(key: string, { limit, windowSec }: { limit: number; windowSec: number }, now: Date): Promise<RateLimitResult> {
    const windowMs = windowSec * 1000;
    const windowStart = Math.floor(now.getTime() / windowMs) * windowMs;
    const id = `${key}|${windowStart}`;
    const bucket = this.buckets.get(id) ?? { windowStart, count: 0 };
    bucket.count += 1;
    this.buckets.set(id, bucket);
    return {
      allowed: bucket.count <= limit,
      count: bucket.count,
      retryAfterSec: Math.max(1, Math.ceil((windowStart + windowMs - now.getTime()) / 1000)),
    };
  }
}

export class MemoryAuditSink implements AuditSink {
  events: AuditEvent[] = [];
  async record(event: AuditEvent) {
    this.events.push(event);
  }
}

export class RecordingSmsProvider implements SmsProvider {
  messages: SmsMessage[] = [];
  failNext = false;

  async send(message: SmsMessage) {
    if (this.failNext) {
      this.failNext = false;
      return { ok: false };
    }
    this.messages.push(message);
    return { ok: true };
  }

  lastCode(): string | null {
    const last = this.messages[this.messages.length - 1];
    return last?.text.match(/\b(\d{6})\b/)?.[1] ?? null;
  }
}
