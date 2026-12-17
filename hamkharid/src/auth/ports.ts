import type { Role } from "./roles";

export type UserStatus = "active" | "suspended" | "deleted";

export interface UserRecord {
  id: string;
  phoneE164: string;
  displayName: string | null;
  status: UserStatus;
  roles: Role[];
}

export interface ChallengeRecord {
  id: string;
  phoneE164: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: Date;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  revokedAt: Date | null;
}

export interface NewChallenge {
  id: string;
  phoneE164: string;
  codeHash: string;
  maxAttempts: number;
  expiresAt: Date;
  createdAt: Date;
  ipHash: string;
}

export interface NewSession {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  ipHash: string;
  userAgent: string | null;
}

/**
 * Persistence port. Implemented by Postgres (production) and by an in-memory
 * double (unit tests). Every method that must be race-free says so.
 */
export interface AuthStore {
  /** Newest challenge for the phone in any state, or null. */
  getLatestChallenge(phoneE164: string): Promise<ChallengeRecord | null>;
  /** Mark all open (unconsumed) challenges of the phone as consumed. */
  invalidateOpenChallenges(phoneE164: string, now: Date): Promise<void>;
  createChallenge(challenge: NewChallenge): Promise<void>;
  /**
   * ATOMIC: attempts += 1 only if the challenge is unconsumed, unexpired and
   * attempts < maxAttempts. Returns the updated row, or null if it was not usable.
   */
  registerAttempt(challengeId: string, now: Date): Promise<ChallengeRecord | null>;
  /** ATOMIC single-use: true only for the one caller that consumes it. */
  consumeChallenge(challengeId: string, now: Date): Promise<boolean>;

  /** Create the user (with the "buyer" role and buyer profile) or update last login. */
  upsertUserByPhone(phoneE164: string, now: Date): Promise<{ user: UserRecord; created: boolean }>;

  createSession(session: NewSession): Promise<void>;
  findSessionWithUser(tokenHash: string): Promise<{ session: SessionRecord; user: UserRecord } | null>;
  touchSession(sessionId: string, lastSeenAt: Date, idleExpiresAt: Date): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, now: Date, reason: string): Promise<boolean>;
  revokeAllUserSessions(
    userId: string,
    now: Date,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number>;

  /** Delete long-expired rows. Returns how many rows were removed per table. */
  purgeExpired(now: Date): Promise<{ challenges: number; sessions: number; rateLimits: number }>;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  /** ATOMIC: counts this hit and reports whether it is within the limit. */
  hit(
    key: string,
    options: { limit: number; windowSec: number },
    now: Date,
  ): Promise<RateLimitResult>;
}

export interface AuditEvent {
  action: string;
  at: Date;
  actorUserId?: string | null;
  entityType?: string;
  entityId?: string;
  ipHash?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditSink {
  record(event: AuditEvent): Promise<void>;
}

export interface SmsMessage {
  to: string;
  text: string;
}

export interface SmsProvider {
  send(message: SmsMessage): Promise<{ ok: boolean }>;
}
