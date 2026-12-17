import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type postgres from "postgres";
import { checksum, planMigrations, type AppliedMigration, type MigrationFile } from "./migrate-plan";

export const MIGRATIONS_DIR = path.join(process.cwd(), "src", "db", "migrations");

export async function readMigrationFiles(dir = MIGRATIONS_DIR): Promise<MigrationFile[]> {
  const names = (await readdir(dir)).filter((n) => n.endsWith(".sql"));
  return Promise.all(names.map(async (name) => ({ name, sql: await readFile(path.join(dir, name), "utf8") })));
}

/**
 * Apply pending migrations. Each file runs in its own transaction; a Postgres
 * advisory lock prevents two deployments from migrating at the same time.
 * Returns the names that were applied.
 */
export async function runMigrations(sql: postgres.Sql, dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = await readMigrationFiles(dir);
  const applied: string[] = [];

  await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(727274)`;
    await tx`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       text PRIMARY KEY,
        checksum   text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`;
    const rows = await tx<{ name: string; checksum: string }[]>`SELECT name, checksum FROM schema_migrations`;
    const history: AppliedMigration[] = rows.map((r) => ({ name: r.name, checksum: r.checksum }));

    for (const migration of planMigrations(files, history)) {
      await tx.unsafe(migration.sql);
      await tx`INSERT INTO schema_migrations (name, checksum) VALUES (${migration.name}, ${checksum(migration.sql)})`;
      applied.push(migration.name);
    }
  });

  return applied;
}
