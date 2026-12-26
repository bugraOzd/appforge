/**
 * Who can reach which route. A new route fails the route inventory test until it is added here, so
 * that a forgotten @RequirePermissions() is noticed.
 */
export const EXPECTED_ACCESS: Record<string, string> = {
  'GET /auth/:provider': 'public',
  'GET /auth/:provider/callback': 'public',
  'GET /auth/providers': 'public',
  'POST /auth/forgot-password': 'public',
  'POST /auth/login': 'public',
  'POST /auth/logout': 'public',
  'POST /auth/refresh': 'public',
  'POST /auth/register': 'public',
  'POST /auth/resend-verification': 'public',
  'POST /auth/reset-password': 'public',
  'POST /auth/verify-email': 'public',
  'GET /health': 'public',

  'DELETE /auth/:provider': 'session',
  'GET /auth/me': 'session',
  'POST /auth/change-password': 'session',

  'GET /audit': 'audit:read',
  'GET /roles': 'roles:manage',
  'POST /roles': 'roles:manage',
  'PUT /roles/:id/permissions': 'roles:manage',
  'GET /users': 'users:read',
  'PATCH /users/:id': 'users:write',
  'PUT /users/:id/roles': 'roles:manage',
};
