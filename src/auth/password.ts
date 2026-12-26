import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getDb } from "@/db/client";

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function passwordMatches(password: string, stored: string): boolean {
  const [salt = "", hash = ""] = stored.split(":");
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== 64) return false;
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, "hex"), 64), expected);
}

export async function findPasswordHash(phone: string): Promise<string | null> {
  const [row] = await getDb()<{ password_hash: string | null }[]>`SELECT password_hash FROM users WHERE phone_e164 = ${phone}`;
  return row?.password_hash ?? null;
}

/** Called only after the SMS code is verified. Never overwrites an existing password. */
export async function completeRegistration(userId: string, name: string, city: string, password: string): Promise<void> {
  await getDb().begin(async (sql) => {
    const updated = await sql`UPDATE users SET password_hash = ${hashPassword(password)}, display_name = ${name}
      WHERE id = ${userId} AND password_hash IS NULL RETURNING id`;
    if (updated.length === 0) return;
    await sql`INSERT INTO buyer_profiles (user_id, default_city, created_at, updated_at)
      VALUES (${userId}, ${city}, now(), now())
      ON CONFLICT (user_id) DO UPDATE SET default_city = ${city}, updated_at = now()`;
  });
}

/** Demo accounts have published numbers and the demo code is visible on screen, so they cannot be reset. */
export const isProtectedPhone = (phone: string) => phone.startsWith("+9890000000");

/** Called only after the SMS code is verified. */
export async function resetPassword(userId: string, password: string): Promise<void> {
  await getDb()`UPDATE users SET password_hash = ${hashPassword(password)} WHERE id = ${userId}`;
}
