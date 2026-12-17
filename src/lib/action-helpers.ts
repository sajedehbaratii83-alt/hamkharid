import "server-only";
import { redirect } from "next/navigation";
import { createPgRateLimiter } from "@/auth/pg-store";
import { getCurrentSession } from "@/auth/session";
import { getDb } from "@/db/client";
import { routes } from "@/lib/routes";

/** Logged-in user, or a redirect to login that returns to `returnTo`. */
export async function requireUser(returnTo: string) {
  const session = await getCurrentSession();
  if (!session) redirect(`${routes.login}?next=${encodeURIComponent(returnTo)}`);
  return session;
}

/** Fixed-window brake per key (stored in Postgres). */
export async function rateAllowed(key: string, limit: number, windowSec: number): Promise<boolean> {
  const result = await createPgRateLimiter(getDb()).hit(key, { limit, windowSec }, new Date());
  return result.allowed;
}

/** Next.js implements redirect()/notFound() by throwing: never swallow those in a catch block. */
export function isRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    /^NEXT_(REDIRECT|NOT_FOUND)/.test((error as { digest: string }).digest)
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidFrom(form: FormData, name: string): string | null {
  const value = String(form.get(name) ?? "");
  return UUID.test(value) ? value.toLowerCase() : null;
}

/** Only the error TYPE is logged: never form values, tokens or other people's ids. */
export function logFailure(scope: string, where: string, error: unknown) {
  console.error(`[${scope}] ${where} failed:`, error instanceof Error ? error.name : "unknown");
}
