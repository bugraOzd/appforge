import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessTokenService } from './access-token.service.js';
import { ACCESS_COOKIE, readCookie } from './auth-cookies.js';
import { type AuthenticatedRequest, IS_PUBLIC } from './auth.decorators.js';
import { RefreshTokenService } from './refresh-token.service.js';

/**
 * Registered globally: a route without @Public() needs a valid access token whose session has not
 * ended. Without the second check, a copied token would work for up to 15 minutes after logout.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readCookie(request, ACCESS_COOKIE);
    const session = token && (await this.accessTokens.verify(token));
    if (!session || !(await this.refreshTokens.isActive(session)))
      throw new UnauthorizedException();
    request.session = session;
    return true;
  }
}
