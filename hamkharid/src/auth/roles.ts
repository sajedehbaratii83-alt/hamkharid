export const ROLES = ["buyer", "seller", "moderator", "support", "admin", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

/** Higher staff roles include the lower staff roles. They do NOT include buyer/seller. */
const IMPLIES: Record<Role, readonly Role[]> = {
  super_admin: ["admin", "moderator", "support"],
  admin: ["moderator", "support"],
  moderator: [],
  support: [],
  seller: [],
  buyer: [],
};

export function effectiveRoles(roles: readonly Role[]): Set<Role> {
  const set = new Set<Role>(roles);
  for (const role of roles) for (const implied of IMPLIES[role]) set.add(implied);
  return set;
}

export function hasRole(roles: readonly Role[], required: Role): boolean {
  return effectiveRoles(roles).has(required);
}

export function hasAnyRole(roles: readonly Role[], required: readonly Role[]): boolean {
  const effective = effectiveRoles(roles);
  return required.some((role) => effective.has(role));
}

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}
