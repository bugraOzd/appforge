import { type ArgumentsHost, Catch, ForbiddenException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth/auth.decorators.js';
import { clientOf } from '../common/client-info.js';
import { errorCode } from '../common/error-code.js';
import { AuditService } from './audit.service.js';

/**
 * Records when a logged-in user is refused with 403, by a guard or by a service. A filter runs
 * after the transaction of the service was rolled back, so the row is not lost with it.
 */
@Catch(ForbiddenException)
export class AccessDeniedFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(AccessDeniedFilter.name);

  constructor(private readonly audit: AuditService) {
    super();
  }

  override catch(exception: ForbiddenException, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<AuthenticatedRequest>();
    const { session } = request;
    if (!session) {
      super.catch(exception, host);
      return;
    }
    void this.record(request, session.userId).then(() => {
      super.catch(exception, host);
    });
  }

  /** Never throws: the user must get the 403 even when the row cannot be written. */
  private async record(request: AuthenticatedRequest, userId: string): Promise<void> {
    // The pattern, not the URL, because a parameter could be something private.
    const { path } = request.route as { path: string };
    try {
      await this.audit.record({
        event: 'access_denied',
        userId,
        client: clientOf(request),
        metadata: { method: request.method, route: path },
      });
    } catch (error) {
      this.logger.error(`Could not record a refused request (${errorCode(error)})`);
    }
  }
}
