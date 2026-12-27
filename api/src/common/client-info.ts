import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

const MAX_USER_AGENT_LENGTH = 256;

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

/** Where a request came from, for audit rows and refresh tokens. */
export const clientOf = (request: Request): ClientInfo => ({
  ip: request.ip ?? null,
  userAgent: request.get('user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
});

export const Client = createParamDecorator((_: unknown, context: ExecutionContext): ClientInfo =>
  clientOf(context.switchToHttp().getRequest<Request>()),
);
