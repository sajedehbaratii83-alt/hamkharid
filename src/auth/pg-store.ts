import type postgres from "postgres";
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
  UserRecord,
} from "./ports";
import { isRole, type Role } from "./roles";

type Sql = postgres.Sql;

interface ChallengeRow {
  id: string;
  phone_e164: string;
  code_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: Date;
  consumed_at: Date | null;
  created_at: Date;
}

interface UserRow {
  id: string;
  phone_e164: string;
  display_name: string | null;
  status: UserRecord["status"];
}

const toChallenge = (r: ChallengeRow): ChallengeRecord => ({
  id: r.id,
  phoneE164: r.phone_e164,
  codeHash: r.code_hash,
  attempts: r.attempts,
  maxAttempts: r.max_attempts,
  expiresAt: r.expires_at,
  consumedAt: r.consumed_at,
  createdAt: r.created_at,
});

async function loadRoles(sql: Sql, userId: string): Promise<Role[]> {
  const rows = await sql<{ role: string }[]>`SELECT role FROM user_roles WHERE user_id = ${userId}`;
  return rows.map((r) => r.role).filter(isRole);
}

const toUser = (row: UserRow, roles: Role[]): UserRecord => ({
  id: row.id,
  phoneE164: row.phone_e164,
  displayName: row.display_name,
  status: row.status,
  roles,
});

/** Postgres implementation of AuthStore. All times are passed in (no reliance on DB clock). */
export function createPgAuthStore(sql: Sql): AuthStore {
  return {
    async getLatestChallenge(phone) {
      const rows = await sql<ChallengeRow[]>`
        SELECT id, phone_e164, code_hash, attempts, max_attempts, expires_at, consumed_at, created_at
        FROM auth_challenges
        WHERE phone_e164 = ${phone}
        ORDER BY created_at DESC
        LIMIT 1`;
      return rows[0] ? toChallenge(rows[0]) : null;
    },

    async invalidateOpenChallenges(phone, now) {
      await sql`UPDATE auth_challenges SET consumed_at = ${now} WHERE phone_e164 = ${phone} AND consumed_at IS NULL`;
    },

    async createChallenge(c: NewChallenge) {
      await sql`
        INSERT INTO auth_challenges (id, phone_e164, code_hash, max_attempts, expires_at, ip_hash, created_at)
        VALUES (${c.id}, ${c.phoneE164}, ${c.codeHash}, ${c.maxAttempts}, ${c.expiresAt}, ${c.ipHash}, ${c.createdAt})`;
    },

    async registerAttempt(id, now) {
      const rows = await sql<ChallengeRow[]>`
        UPDATE auth_challenges
        SET attempts = attempts + 1
        WHERE id = ${id}
          AND consumed_at IS NULL
          AND expires_at > ${now}
          AND attempts < max_attempts
        RETURNING id, phone_e164, code_hash, attempts, max_attempts, expires_at, consumed_at, created_at`;
      return rows[0] ? toChallenge(rows[0]) : null;
    },

    async consumeChallenge(id, now) {
      const rows = await sql`
        UPDATE auth_challenges SET consumed_at = ${now}
        WHERE id = ${id} AND consumed_at IS NULL
        RETURNING id`;
      return rows.length > 0;
    },

    async upsertUserByPhone(phone, now) {
      return sql.begin(async (tx) => {
        const rows = await tx<(UserRow & { created: boolean })[]>`
          INSERT INTO users (phone_e164, phone_verified_at, last_login_at, created_at, updated_at)
          VALUES (${phone}, ${now}, ${now}, ${now}, ${now})
          ON CONFLICT (phone_e164) DO UPDATE
            SET phone_verified_at = COALESCE(users.phone_verified_at, EXCLUDED.phone_verified_at),
                last_login_at = EXCLUDED.last_login_at,
                updated_at = EXCLUDED.updated_at
          RETURNING id, phone_e164, display_name, status, (xmax = 0) AS created`;
        const row = rows[0];
        if (!row) throw new Error("upsertUserByPhone returned no row");

        if (row.created) {
          await tx`INSERT INTO user_roles (user_id, role) VALUES (${row.id}, 'buyer') ON CONFLICT DO NOTHING`;
          await tx`INSERT INTO buyer_profiles (user_id) VALUES (${row.id}) ON CONFLICT DO NOTHING`;
        }
        const roles = await loadRoles(tx as unknown as Sql, row.id);
        return { user: toUser(row, roles), created: row.created };
      });
    },

    async createSession(s: NewSession) {
      await sql`
        INSERT INTO sessions
          (id, user_id, token_hash, created_at, last_seen_at, idle_expires_at, absolute_expires_at, ip_hash, user_agent)
        VALUES
          (${s.id}, ${s.userId}, ${s.tokenHash}, ${s.createdAt}, ${s.createdAt}, ${s.idleExpiresAt},
           ${s.absoluteExpiresAt}, ${s.ipHash}, ${s.userAgent})`;
    },

    async findSessionWithUser(tokenHash) {
      const rows = await sql<
        {
          s_id: string;
          user_id: string;
          token_hash: string;
          created_at: Date;
          last_seen_at: Date;
          idle_expires_at: Date;
          absolute_expires_at: Date;
          revoked_at: Date | null;
          phone_e164: string;
          display_name: string | null;
          status: UserRecord["status"];
        }[]
      >`
        SELECT s.id AS s_id, s.user_id, s.token_hash, s.created_at, s.last_seen_at, s.idle_expires_at,
               s.absolute_expires_at, s.revoked_at, u.phone_e164, u.display_name, u.status
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ${tokenHash}
        LIMIT 1`;
      const r = rows[0];
      if (!r) return null;
      const session: SessionRecord = {
        id: r.s_id,
        userId: r.user_id,
        tokenHash: r.token_hash,
        createdAt: r.created_at,
        lastSeenAt: r.last_seen_at,
        idleExpiresAt: r.idle_expires_at,
        absoluteExpiresAt: r.absolute_expires_at,
        revokedAt: r.revoked_at,
      };
      const roles = await loadRoles(sql, r.user_id);
      return {
        session,
        user: toUser({ id: r.user_id, phone_e164: r.phone_e164, display_name: r.display_name, status: r.status }, roles),
      };
    },

    async touchSession(id, lastSeenAt, idleExpiresAt) {
      await sql`UPDATE sessions SET last_seen_at = ${lastSeenAt}, idle_expires_at = ${idleExpiresAt} WHERE id = ${id}`;
    },

    async revokeSessionByTokenHash(tokenHash, now, reason) {
      const rows = await sql`
        UPDATE sessions SET revoked_at = ${now}, revoked_reason = ${reason}
        WHERE token_hash = ${tokenHash} AND revoked_at IS NULL
        RETURNING id`;
      return rows.length > 0;
    },

    async revokeAllUserSessions(userId, now, reason, exceptSessionId) {
      const rows = await sql`
        UPDATE sessions SET revoked_at = ${now}, revoked_reason = ${reason}
        WHERE user_id = ${userId}
          AND revoked_at IS NULL
          AND (${exceptSessionId ?? null}::uuid IS NULL OR id <> ${exceptSessionId ?? null}::uuid)
        RETURNING id`;
      return rows.length;
    },

    async purgeExpired(now) {
      const day = 24 * 3600 * 1000;
      const challengeCutoff = new Date(now.getTime() - day);
      const sessionCutoff = new Date(now.getTime() - 7 * day);
      const rateCutoff = new Date(now.getTime() - 2 * day);

      const challenges = await sql`DELETE FROM auth_challenges WHERE expires_at < ${challengeCutoff}`;
      const sessions = await sql`
        DELETE FROM sessions
        WHERE absolute_expires_at < ${sessionCutoff} OR revoked_at < ${sessionCutoff}`;
      const rateLimits = await sql`DELETE FROM rate_limits WHERE window_start < ${rateCutoff}`;
      return { challenges: challenges.count, sessions: sessions.count, rateLimits: rateLimits.count };
    },
  };
}

/** Atomic fixed-window counter in Postgres (one statement = no race). */
export function createPgRateLimiter(sql: Sql): RateLimiter {
  return {
    async hit(key, { limit, windowSec }, now): Promise<RateLimitResult> {
      const windowMs = windowSec * 1000;
      const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
      const rows = await sql<{ count: number }[]>`
        INSERT INTO rate_limits (key, window_start, count)
        VALUES (${key}, ${windowStart}, 1)
        ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
        RETURNING count`;
      const count = rows[0]?.count ?? 1;
      return {
        allowed: count <= limit,
        count,
        retryAfterSec: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)),
      };
    },
  };
}

export function createPgAuditSink(sql: Sql): AuditSink {
  return {
    async record(e: AuditEvent) {
      await sql`
        INSERT INTO audit_logs (occurred_at, actor_user_id, action, entity_type, entity_id, ip_hash, metadata)
        VALUES (${e.at}, ${e.actorUserId ?? null}, ${e.action}, ${e.entityType ?? null}, ${e.entityId ?? null},
                ${e.ipHash ?? null}, ${sql.json((e.metadata ?? {}) as postgres.JSONValue)})`;
    },
  };
}
