/**
 * Give (or take away) a staff role. Run on YOUR machine; there is deliberately no web page for this.
 *   npm run user:role -- +989121234567 admin
 *   npm run user:role -- +989121234567 admin --revoke
 * Allowed roles: moderator, support, admin. (super_admin is never set from here: change it directly in the database.)
 * The person must have logged in at least once (so the account exists). Uses DATABASE_URL_UNPOOLED if set, else DATABASE_URL.
 */
import postgres from "postgres";

const STAFF_ROLES = ["moderator", "support", "admin"] as const;

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // no .env.local: rely on the real environment
  }
  const args = process.argv.slice(2);
  const revoke = args.includes("--revoke");
  const [phone, role] = args.filter((a) => !a.startsWith("--"));

  if (!phone || !/^\+989\d{9}$/.test(phone) || !role || !(STAFF_ROLES as readonly string[]).includes(role)) {
    console.error(`Usage: npm run user:role -- +989XXXXXXXXX <${STAFF_ROLES.join("|")}> [--revoke]`);
    process.exit(1);
  }
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL (or DATABASE_URL_UNPOOLED) is not set. See docs/SETUP.md.");
    process.exit(1);
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [user] = await sql<{ id: string }[]>`SELECT id FROM users WHERE phone_e164 = ${phone} AND status = 'active'`;
    if (!user) {
      console.error("No active account with this phone number. Ask the person to log in once first.");
      process.exit(1);
    }
    if (revoke) {
      await sql`DELETE FROM user_roles WHERE user_id = ${user.id} AND role = ${role}`;
    } else {
      await sql`INSERT INTO user_roles (user_id, role) VALUES (${user.id}, ${role}) ON CONFLICT DO NOTHING`;
    }
    // The audit row stores the user id, never the phone number.
    await sql`
      INSERT INTO audit_logs (action, entity_type, entity_id, metadata)
      VALUES (${revoke ? "role.revoked_cli" : "role.granted_cli"}, 'user', ${user.id}, ${sql.json({ role })})`;
    console.log(`${revoke ? "Removed" : "Granted"} role "${role}" ${revoke ? "from" : "to"} the account (id ${user.id.slice(0, 8)}…).`);
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
