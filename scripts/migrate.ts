/**
 * Apply database migrations:   npm run db:migrate
 * Uses DATABASE_URL_UNPOOLED if set (recommended for migrations), else DATABASE_URL.
 * Reads .env.local automatically.
 */
import postgres from "postgres";
import { runMigrations } from "../src/db/migrate";

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // no .env.local: rely on the real environment (CI, Vercel build, etc.)
  }

  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL (or DATABASE_URL_UNPOOLED) is not set. See docs/SETUP.md.");
    process.exit(1);
  }

  const target = new URL(url);
  console.log(`Migrating database "${target.pathname.slice(1)}" on ${target.hostname} ...`);

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const applied = await runMigrations(sql);
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is already up to date.");
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
