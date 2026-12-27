import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER = 'X-Requested-With';

export const needsCsrfHeader = (method: string) => !SAFE_METHODS.has(method);

/**
 * Requires a custom header on state-changing requests. A form on another site cannot send it,
 * and a script on another origin needs a CORS preflight, which only the web app's origin passes.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!needsCsrfHeader(request.method) || request.get(CSRF_HEADER)) return true;
    throw new ForbiddenException(`Missing ${CSRF_HEADER} header`);
  }
}
