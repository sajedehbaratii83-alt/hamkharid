import "server-only";
import postgres from "postgres";
import { getEnv } from "@/lib/env";

export type Sql = postgres.Sql;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not set. See docs/SETUP.md (database section).");
    this.name = "DatabaseNotConfiguredError";
  }
}

const globalForDb = globalThis as unknown as { __hamkharidSql?: Sql };

/**
 * Shared Postgres client (lazy). Use the POOLED connection string on serverless
 * (e.g. Neon "-pooler" host); `prepare: false` keeps it compatible with PgBouncer.
 */
export function getDb(): Sql {
  if (!globalForDb.__hamkharidSql) {
    const url = getEnv().DATABASE_URL;
    if (!url) throw new DatabaseNotConfiguredError();
    globalForDb.__hamkharidSql = postgres(url, {
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
    });
  }
  return globalForDb.__hamkharidSql;
}
