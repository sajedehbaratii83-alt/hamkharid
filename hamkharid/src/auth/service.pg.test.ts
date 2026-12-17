import path from "node:path";
import { describe } from "vitest";
import { createAuthService } from "./service";
import { createPgAuditSink, createPgAuthStore, createPgRateLimiter } from "./pg-store";
import { RecordingSmsProvider } from "./memory";
import { defineAuthServiceTests, FakeClock, type AuthHarness } from "./service.suite";

/**
 * Runs the SAME behavior suite against a real PostgreSQL database.
 *   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/hamkharid_test npm test
 * WARNING: use a throw-away database. Migrations are applied to it.
 */
const url = process.env.TEST_DATABASE_URL;
const SECRET = "integration-secret-".padEnd(40, "x");

describe.skipIf(!url)("postgres integration", () => {
  let ready: Promise<{ sql: import("postgres").Sql }> | undefined;

  async function getSql() {
    ready ??= (async () => {
      const postgres = (await import("postgres")).default;
      const { runMigrations } = await import("../db/migrate");
      const sql = postgres(url as string, { max: 5, onnotice: () => {} });
      await runMigrations(sql, path.join(process.cwd(), "src", "db", "migrations"));
      return { sql };
    })();
    return (await ready).sql;
  }

  defineAuthServiceTests("postgres", async (): Promise<AuthHarness> => {
    const sql = await getSql();
    const store = createPgAuthStore(sql);
    const sms = new RecordingSmsProvider();
    const clock = new FakeClock();
    const audit = createPgAuditSink(sql);
    const service = createAuthService({
      store,
      limiter: createPgRateLimiter(sql),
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
        await sql`UPDATE users SET status = 'suspended' WHERE phone_e164 = ${phone}`;
      },
      async latestCodeHash(phone) {
        return (await store.getLatestChallenge(phone))?.codeHash ?? null;
      },
      async auditActions() {
        const rows = await sql<{ action: string }[]>`SELECT action FROM audit_logs ORDER BY id DESC LIMIT 50`;
        return rows.map((r) => r.action);
      },
    };
  });
});
