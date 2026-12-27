/** What the API answers. Keep in step with the DTOs in `api/src`. */

export interface User {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

/** `GET /api/auth/me` */
export interface Me extends User {
  hasPassword: boolean;
  linkedProviders: string[];
  permissions: string[];
}

export type Permission = 'users:read' | 'users:write' | 'roles:manage' | 'audit:read';
