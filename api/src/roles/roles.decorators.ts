import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import type { Permission } from './permissions.js';

export const REQUIRED_PERMISSIONS = 'requiredPermissions';
export const REQUIRED_ROLES = 'requiredRoles';

type AtLeastOne<T> = [T, ...T[]];

/**
 * The user needs all of these permissions. On a class it covers every route, and a decorator on
 * a method adds to it instead of replacing it. The API docs then only show the one on the method.
 */
export const RequirePermissions = (...permissions: AtLeastOne<Permission>) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS, permissions),
    ApiForbiddenResponse({ description: `Needs the permission ${permissions.join(' and ')}` }),
  );

/**
 * The user needs one of these roles. Prefer @RequirePermissions(): roles can be changed while the
 * application runs, and only the admin role is protected from being handed out by non-admins.
 */
export const Roles = (...roles: AtLeastOne<string>) =>
  applyDecorators(
    SetMetadata(REQUIRED_ROLES, roles),
    ApiForbiddenResponse({ description: `Needs the role ${roles.join(' or ')}` }),
  );
