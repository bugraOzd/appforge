import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth/auth.decorators.js';
import { AccessService } from './access.service.js';
import { REQUIRED_PERMISSIONS, REQUIRED_ROLES } from './roles.decorators.js';

/**
 * Registered globally, after the auth guard. Checks @RequirePermissions() and @Roles(). A route
 * without either only needs a session.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permissions = this.required(REQUIRED_PERMISSIONS, context).flat();
    const roleLists = this.required(REQUIRED_ROLES, context);
    if (permissions.length === 0 && roleLists.length === 0) return true;

    // Also reached when a route is marked @Public() by mistake: then there is no session.
    const { session } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const access = session && (await this.access.load(session.userId));
    if (!access) throw new UnauthorizedException();

    const allowed =
      permissions.every((permission) => access.permissions.has(permission)) &&
      roleLists.every((roles) => roles.some((role) => access.roles.has(role)));
    if (!allowed) throw new ForbiddenException();
    return true;
  }

  /** What the class and the method ask for. Both must be satisfied. */
  private required(key: string, context: ExecutionContext): string[][] {
    return this.reflector
      .getAll<(string[] | undefined)[]>(key, [context.getClass(), context.getHandler()])
      .filter((list) => list !== undefined);
  }
}
