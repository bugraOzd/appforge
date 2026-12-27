import { ADMIN_ROLE } from './permissions.js';

/** What a user may do. */
export interface Access {
  roles: ReadonlySet<string>;
  permissions: ReadonlySet<string>;
}

export interface RoleGrant {
  name: string;
  permissions: readonly string[];
}

export function toAccess(roles: readonly RoleGrant[]): Access {
  return {
    roles: new Set(roles.map(({ name }) => name)),
    permissions: new Set(roles.flatMap(({ permissions }) => permissions)),
  };
}

/**
 * Whether `actor` has everything that `other` has. Nobody may hand out, take away or act on more
 * than they have themselves. Otherwise `roles:manage` alone would be enough to become an admin.
 */
export function covers(actor: Access, other: Access): boolean {
  if (other.roles.has(ADMIN_ROLE) && !actor.roles.has(ADMIN_ROLE)) return false;
  return [...other.permissions].every((permission) => actor.permissions.has(permission));
}

/** The items that are in only one of the two lists. */
export function difference<T>(before: readonly T[], after: readonly T[]) {
  return {
    added: after.filter((item) => !before.includes(item)),
    removed: before.filter((item) => !after.includes(item)),
  };
}
