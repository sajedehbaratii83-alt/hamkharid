/**
 * Insert clearly-fictional DEVELOPMENT users:   npm run db:seed:dev
 *
 * These accounts can log in with the mock SMS code, so they must NEVER exist in a real
 * environment. The script refuses to run in production/preview, and refuses non-local
 * databases unless you pass --allow-remote (e.g. a personal Neon dev branch).
 */
import postgres from "postgres";

const DEMO_USERS = [
  { phone: "+989000000001", name: "[نمونه] مدیر", roles: ["buyer", "admin"] },
  { phone: "+989000000002", name: "[نمونه] خریدار", roles: ["buyer"] },
  { phone: "+989000000003", name: "[نمونه] فروشنده", roles: ["buyer", "seller"] },
] as const;

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // ignore
  }

  if (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "production") {
    console.error("Refusing to seed demo users in a production-like environment.");
    process.exit(1);
  }

  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. See docs/SETUP.md.");
    process.exit(1);
  }
  const host = new URL(url).hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  if (!isLocal && !process.argv.includes("--allow-remote")) {
    console.error(`"${host}" is not a local database. Re-run with --allow-remote ONLY if this is a throw-away dev database.`);
    process.exit(1);
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      for (const demo of DEMO_USERS) {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (phone_e164, display_name, phone_verified_at)
          VALUES (${demo.phone}, ${demo.name}, now())
          ON CONFLICT (phone_e164) DO UPDATE SET display_name = EXCLUDED.display_name
          RETURNING id`;
        if (!user) throw new Error("seed failed");
        for (const role of demo.roles) {
          await tx`INSERT INTO user_roles (user_id, role) VALUES (${user.id}, ${role}) ON CONFLICT DO NOTHING`;
        }
        await tx`INSERT INTO buyer_profiles (user_id) VALUES (${user.id}) ON CONFLICT DO NOTHING`;
        if (demo.roles.some((r) => r === "seller")) {
          await tx`
            INSERT INTO seller_profiles (user_id, store_name, slug, verification_status)
            VALUES (${user.id}, '[نمونه] فروشگاه', 'demo-store', 'verified')
            ON CONFLICT (user_id) DO NOTHING`;
        }
      }
    });
    console.log("Demo users ready (log in with the mock SMS code):");
    for (const demo of DEMO_USERS) console.log(`  ${demo.phone}  ${demo.name}  [${demo.roles.join(", ")}]`);
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
