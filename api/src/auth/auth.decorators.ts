import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { ApiSecurity } from '@nestjs/swagger';
import type { Request } from 'express';
import type { Session } from './access-token.service.js';

/** For routes that take a password or cause a mail, per client IP and route. */
export const CREDENTIALS_LIMIT = { default: { limit: 10, ttl: 60_000 } };

export const IS_PUBLIC = 'isPublic';

/** Opts a route out of the global auth guard. Every other route needs a valid session. */
export const Public = () =>
  // The empty requirement says in the API docs that no session is needed.
  applyDecorators(SetMetadata(IS_PUBLIC, true), ApiSecurity({}));

export type AuthenticatedRequest = Request & { session?: Session };

/** The session that the auth guard verified. Not available on public routes. */
export const CurrentSession = createParamDecorator(
  (_: unknown, context: ExecutionContext): Session => {
    const { session } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!session) throw new Error('@CurrentSession() was used on a public route');
    return session;
  },
);
