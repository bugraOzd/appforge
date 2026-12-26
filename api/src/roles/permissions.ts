/**
 * Every permission the application knows, as `resource:action`. The seed copies this list into
 * the database and gives all of it to the admin role, so run the seed after adding one.
 */
export const PERMISSIONS = ['users:read', 'users:write', 'roles:manage', 'audit:read'] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Always has every permission. The API refuses to change that. */
export const ADMIN_ROLE = 'admin';

/** Every active user has this role without a row in `UserRole`. It starts without permissions. */
export const DEFAULT_ROLE = 'user';
