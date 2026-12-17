/** Who may do what in the admin area. Pure. Every admin page AND every admin action checks this on the server. */
import { hasAnyRole, type Role } from "@/auth/roles";

export type Permission = "admin.access" | "sellers.review" | "reports.handle" | "tickets.handle" | "audit.view";

const REQUIRED_ROLES: Record<Permission, readonly Role[]> = {
  "admin.access": ["moderator", "support", "admin"],
  "sellers.review": ["admin"],
  "reports.handle": ["moderator"],
  "tickets.handle": ["support"],
  "audit.view": ["admin"],
};

/** Higher staff roles imply the lower ones (see effectiveRoles), so an admin can do everything here. */
export function can(roles: readonly Role[], permission: Permission): boolean {
  return hasAnyRole(roles, REQUIRED_ROLES[permission]);
}

export const ADMIN_ROLES: readonly Role[] = REQUIRED_ROLES["admin.access"];
