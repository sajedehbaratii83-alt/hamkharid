import "server-only";
import { notFound } from "next/navigation";
import { requireSession } from "@/auth/session";
import { can, type Permission } from "./permissions";

/**
 * Call at the top of EVERY admin page. A shared layout is not enough: Next.js keeps layouts mounted during
 * client-side navigation, so the layout would not re-check the role. Users without the permission get a 404
 * (the admin area is not revealed).
 */
export async function requirePagePermission(returnTo: string, permission: Permission) {
  const session = await requireSession(returnTo);
  if (!can(session.user.roles, permission)) notFound();
  return session;
}
