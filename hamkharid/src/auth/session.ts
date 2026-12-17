import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/lib/routes";
import { getAuthService } from "./server";
import type { AuthenticatedSession } from "./service";
import { hasAnyRole, type Role } from "./roles";

/**
 * "__Host-" prefix (production): the browser only accepts the cookie if it is Secure,
 * has Path=/ and no Domain, so it cannot be overwritten from a sibling subdomain.
 */
export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production" ? "__Host-hk_session" : "hk_session";

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true, // not readable by JavaScript (limits XSS impact)
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const, // not sent on cross-site POSTs (CSRF defense, with Next's Origin check on Server Actions)
    path: "/",
    expires,
  };
}

/** Current session for this request (deduplicated per request). Fails closed: any error means "not logged in". */
export const getCurrentSession = cache(async (): Promise<AuthenticatedSession | null> => {
  try {
    const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return await getAuthService().validateSession(token);
  } catch (error) {
    console.error("[auth] session lookup failed:", error instanceof Error ? error.name : "unknown");
    return null;
  }
});

/** Use at the top of a protected page. Sends visitors to login and back. */
export async function requireSession(returnTo: string): Promise<AuthenticatedSession> {
  const session = await getCurrentSession();
  if (!session) redirect(`${routes.login}?next=${encodeURIComponent(returnTo)}`);
  return session;
}

/** Like requireSession, plus a role check. Users without the role get a 404 (do not reveal admin pages). */
export async function requireRole(returnTo: string, roles: readonly Role[]): Promise<AuthenticatedSession> {
  const session = await requireSession(returnTo);
  if (!hasAnyRole(session.user.roles, roles)) notFound();
  return session;
}
